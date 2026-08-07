import {PluginFileAPI} from 'sn-plugin-lib';
import {LOG, SCHEMA_V, TAG_DEF, TAG_DEFMARK, TAG_REF} from '../constants';
import {SymbolTable, SymbolRecord, RefLocation, OrphanGroup} from '../model/types';
import {parseTag, buildRefTag, buildRefPadTag, makeRefId} from '../utils/tags';
import {readStorageJson, writeStorageJson} from '../utils/fileStorage';
import {buildStrokeLinkEl} from '../utils/strokeLink';
import {updateBusyText} from './pickerBridge';

// Note: PluginFileAPI.getElements has reversed argument order vs. all other
// file APIs: getElements(page, notePath) — see SDK_DOC.
function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// ---- low-level read/write ---------------------------------------------------

// The storage file is a JSON map: { [filePath: string]: SymbolTable }.
// Multiple notes are keyed by their absolute path so a single plugin install
// can serve all notes on the device.

// Read the SymbolTable for this note from the storage file.
// Returns null if the file is absent or has no entry for this note path.
export async function readTable(filePath: string): Promise<SymbolTable | null> {
  const raw = await readStorageJson();
  if (!raw) return null;
  try {
    const map = JSON.parse(raw) as Record<string, SymbolTable>;
    return map[filePath] ?? null;
  } catch {
    return null;
  }
}

// Persist an updated SymbolTable for this note.
// Reads the current storage map, upserts the entry, writes back atomically.
export async function writeTable(filePath: string, table: SymbolTable): Promise<void> {
  const raw = await readStorageJson();
  let map: Record<string, SymbolTable> = {};
  if (raw) {
    try { map = JSON.parse(raw); } catch {}
  }
  map[filePath] = table;
  await writeStorageJson(JSON.stringify(map));
  console.log(`${LOG} writeTable: wrote table for ${filePath} (${table.symbols.length} symbol(s))`);
}

// ---- higher-level helpers ---------------------------------------------------

// Return the current table, or an empty one if it doesn't exist yet.
export async function getOrCreateTable(filePath: string): Promise<SymbolTable> {
  return (await readTable(filePath)) ?? {v: SCHEMA_V, symbols: []};
}

// Add or replace a symbol record in the table and persist.
export async function upsertSymbol(filePath: string, record: SymbolRecord): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const idx = table.symbols.findIndex(s => s.id === record.id);
  if (idx >= 0) table.symbols[idx] = record;
  else table.symbols.push(record);
  await writeTable(filePath, table);
}

// Add a reference location to an existing symbol.
export async function addRef(
  filePath: string,
  symbolId: string,
  ref: RefLocation,
): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) {
    console.error(`${LOG} addRef: symbol ${symbolId} not found in table`);
    return;
  }
  sym.refs.push(ref);
  await writeTable(filePath, table);
}

// Remove a reference instance (by refId) from a symbol.
export async function removeRef(
  filePath: string,
  symbolId: string,
  refId: string,
): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return;
  sym.refs = sym.refs.filter(r => r.refId !== refId);
  await writeTable(filePath, table);
}

// ---- self-heal --------------------------------------------------------------

// Scan all pages for TD_DEF / TD_REF strokes and reconstruct a SymbolTable
// from the distributed tags. Used when the storage file is missing or has no
// entry for this note (e.g. first use after reinstall, or note shared from
// another device). Stops after STREAK_LIMIT consecutive empty pages.
//
// The race timeout exists to skip past genuinely nonexistent pages quickly
// (confirmed via B-015 trace: a real "page doesn't exist" response resolves
// in ~13ms, timeout or not) — it must NOT be mistaken for a page-is-empty
// signal on a slow-but-real read. Per SDK_DOC.md, getElements cost scales
// with a page's element count and can legitimately take seconds on a
// content-heavy page, so the ceiling needs to comfortably exceed that,
// not just bound a fast "no such page" case.
function getElementsTimeout(filePath: string, page: number): Promise<any> {
  return Promise.race([
    getElements(filePath, page),
    new Promise<{success: false}>(resolve => setTimeout(() => resolve({success: false}), 10000)),
  ]);
}

// Retry a failed fetch a bounded number of times before treating it as a
// real failure (B-038): collapsing "page transiently unreadable" into
// "reached the end of the note" or "content deleted" caused genuine data
// loss. A real failure/timeout resolves in ~13ms regardless of the 10s
// ceiling above (B-015), so a couple of retries stays well inside budget.
const FETCH_RETRIES = 2;
async function getElementsWithRetry(filePath: string, page: number): Promise<any> {
  let res: any;
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    res = await getElementsTimeout(filePath, page);
    if (res?.success) return res;
  }
  return res;
}

interface ScanResult {
  symbolMap: Map<string, SymbolRecord>;
  pendingRefs: Map<string, RefLocation[]>; // refs whose def was never found
  reportPage: number | null; // page holding the orphan-report title marker, if any
  // One entry per "symbolId:refId" found tagged on a reflink (stroke-link)
  // element anywhere in the note. Normally exactly one per known ref — more
  // than one means a copy-pasted duplicate sharing that ref's identity
  // (CR-006): the reflink's own controlTrailNums unambiguously owns its
  // strokes, so no spatial guessing is needed to tell instances apart.
  reflinksByTag: Map<string, Array<{page: number; numInPage: number}>>;
  // Every 'defcontent'-tagged element sighted anywhere in the note, keyed
  // by symbolId (B-061) — lets a caller find/strip stale content left
  // behind on a page other than wherever it's currently operating (e.g.
  // recoverOrphanAction's REQ-114 cleanup, which used to only check the
  // recovery page and missed content left on the old, now-deleted
  // definition's own page).
  defContentPagesById: Map<string, Array<{page: number; numInPage: number}>>;
  // Every page where a 'def'-kind (not 'defm'/'defmark') anchor stroke was
  // seen for a given symbol id (B-048) — exactly one such stroke exists per
  // physical definition instance, so more than one page here means the
  // definition was duplicated (copy-paste), not just multi-stroke.
  defTagPagesById: Map<string, number[]>;
  // True if the scan gave up early because of unresolved fetch failures
  // (even after getElementsWithRetry's retries), rather than a genuine
  // run of successfully-read, tag-less pages or reaching MAX_PAGES
  // (B-038). Callers must not treat a symbol/ref missing from this
  // scan's maps as proof of deletion when this is true — the scan simply
  // never got a conclusive look, and a false "not found" here silently
  // wipes real content.
  stoppedDueToFailure: boolean;
}

export async function scanTags(filePath: string): Promise<ScanResult> {
  const symbolMap = new Map<string, SymbolRecord>();
  const pendingRefs = new Map<string, RefLocation[]>(); // refs seen before their def
  const reflinksByTag = new Map<string, Array<{page: number; numInPage: number}>>();
  const defContentPagesById = new Map<string, Array<{page: number; numInPage: number}>>();
  const defTagPagesById = new Map<string, number[]>();
  let reportPage: number | null = null;

  // Parses one page's elements for TD_* tags, mutating the maps above.
  // Shared by both scan strategies below (B-041) so the tag-parsing logic
  // isn't duplicated.
  function processPage(page: number, elements: any[]): boolean {
    let foundTag = false;
    for (const el of elements) {
      const tag = parseTag(el?.userData);
      if (tag.kind === 'def') {
        foundTag = true;
        // B-048: every def-kind stroke anchors one physical definition
        // instance — record every page one is seen on, regardless of
        // whether it's a new or already-known symbol id.
        const pages = defTagPagesById.get(tag.id) ?? [];
        pages.push(page);
        defTagPagesById.set(tag.id, pages);
        // A prior 'defmark' sighting on this same page may have already
        // created the entry (see below) — reaffirm defPage without
        // dropping refs it already buffered.
        const existing = symbolMap.get(tag.id);
        if (existing) {
          existing.defPage = page;
        } else {
          const buffered = pendingRefs.get(tag.id) ?? [];
          pendingRefs.delete(tag.id);
          symbolMap.set(tag.id, {id: tag.id, defPage: page, refs: buffered});
        }
      } else if (tag.kind === 'defmark') {
        // The ≝ marker alone also counts as proof the definition is
        // intentionally still there (B-023, erase-first redefine
        // workflow) — only create the entry if 'def' hasn't already.
        foundTag = true;
        if (!symbolMap.has(tag.id)) {
          const buffered = pendingRefs.get(tag.id) ?? [];
          pendingRefs.delete(tag.id);
          symbolMap.set(tag.id, {id: tag.id, defPage: page, refs: buffered});
        }
      } else if (tag.kind === 'ref') {
        foundTag = true;
        const sym = symbolMap.get(tag.id);
        if (sym) {
          if (!sym.refs.some(r => r.refId === tag.refId)) sym.refs.push({page, refId: tag.refId});
        } else {
          const pending = pendingRefs.get(tag.id) ?? [];
          if (!pending.some(r => r.refId === tag.refId)) pending.push({page, refId: tag.refId});
          pendingRefs.set(tag.id, pending);
        }
      } else if (tag.kind === 'reflink') {
        foundTag = true;
        const key = `${tag.id}:${tag.refId}`;
        const entries = reflinksByTag.get(key) ?? [];
        entries.push({page, numInPage: el.numInPage});
        reflinksByTag.set(key, entries);
      } else if (tag.kind === 'report') {
        foundTag = true;
        reportPage = page;
      } else if (tag.kind === 'defcontent') {
        foundTag = true;
        const entries = defContentPagesById.get(tag.id) ?? [];
        entries.push({page, numInPage: el.numInPage});
        defContentPagesById.set(tag.id, entries);
      } else if (tag.kind === 'defm' || tag.kind === 'table' || tag.kind === 'hl') {
        foundTag = true;
      }
    }
    return foundTag;
  }

  // B-041: getNoteTotalPageNum gives the note's real page count directly
  // — no need to guess "did I reach the end?" from a failure streak.
  // Reaching this exact bound is always conclusive; any getElements
  // failure *within* it is unambiguously real (that page is supposed to
  // exist), never a legitimate end-of-note signal. This is what
  // `generateOrphanReport`'s page-placement logic already relies on
  // (`orphanReport.ts`), so it's assumed reliable here too.
  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const knownTotal: number | null = typeof totalRes?.result === 'number' ? totalRes.result : null;

  let stoppedDueToFailure = false;

  if (knownTotal !== null) {
    for (let page = 0; page < knownTotal; page++) {
      // CR-017: no-op unless the busy indicator is actually showing.
      updateBusyText(`Scanning page ${page + 1} of ${knownTotal}…`);
      const res: any = await getElementsWithRetry(filePath, page);
      if (!res?.success) {
        stoppedDueToFailure = true;
        continue;
      }
      processPage(page, res.result ?? []);
    }
  } else {
    // Fallback (getNoteTotalPageNum itself failed — rare): degrade to the
    // previous streak-based heuristic, which can still mistake a
    // transient failure run for genuine end-of-note.
    const MAX_PAGES = 100;
    const STREAK_LIMIT = 3;
    let emptyStreak = 0;
    let streakHasFailure = false;

    for (let page = 0; page < MAX_PAGES; page++) {
      const res: any = await getElementsWithRetry(filePath, page);
      if (!res?.success) {
        streakHasFailure = true;
        if (++emptyStreak >= STREAK_LIMIT) { stoppedDueToFailure = streakHasFailure; break; }
        continue;
      }
      const foundTag = processPage(page, res.result ?? []);
      if (foundTag) streakHasFailure = false;
      emptyStreak = foundTag ? 0 : emptyStreak + 1;
      if (emptyStreak >= STREAK_LIMIT) { stoppedDueToFailure = streakHasFailure; break; }
    }
  }

  return {symbolMap, pendingRefs, reportPage, reflinksByTag, defContentPagesById, defTagPagesById, stoppedDueToFailure};
}

// B-048: reduce a scan's per-page def-tag sightings to just the symbol ids
// with more than one physical definition instance (duplicated via
// copy-paste) — the pages list doubles as evidence for the user-facing
// refusal message.
function computeDuplicateDefs(scan: ScanResult): Map<string, number[]> {
  const result = new Map<string, number[]>();
  for (const [id, pages] of scan.defTagPagesById) {
    if (pages.length > 1) result.set(id, pages);
  }
  return result;
}

async function buildTableFromScan(filePath: string): Promise<{table: SymbolTable; duplicateDefs: Map<string, number[]>}> {
  const scan = await scanTags(filePath);
  const symbols = Array.from(scan.symbolMap.values());
  console.log(`${LOG} buildTableFromScan: found ${symbols.length} symbol(s)`);
  return {table: {v: SCHEMA_V, symbols}, duplicateDefs: computeDuplicateDefs(scan)};
}

// Full-note scan for references whose symbol id has no matching definition
// anywhere in the note. Independent of the persisted table (which drops an
// orphaned symbol's ref list once healed) — reads tags directly off pages.
// Also surfaces the existing orphan-report page (if any), found in the same
// scan pass, so callers don't need a second full-note scan to locate it.
export async function findOrphanedReferences(
  filePath: string,
): Promise<{
  groups: OrphanGroup[];
  reportPage: number | null;
  inconclusive: boolean;
  defContentPagesById: Map<string, Array<{page: number; numInPage: number}>>;
}> {
  const {pendingRefs, reflinksByTag, reportPage, defContentPagesById, stoppedDueToFailure} = await scanTags(filePath);
  const groups = Array.from(pendingRefs.entries())
    .map(([symbolId, refs]) => {
      // B-042: pendingRefs dedupes by refId (one TD_REF stroke sighting
      // per id), but a copy-pasted, not-yet-disambiguated duplicate
      // carries the identical refId on every copy — collapsing N
      // physical copies into one entry. reflinksByTag has one entry per
      // actual reflink (stroke-link) instance regardless of shared
      // identity (the same data healTable uses to detect duplicates) —
      // expand using it so each copy gets its own row in the report.
      const expandedRefs = refs.flatMap(ref => {
        const instances = reflinksByTag.get(`${symbolId}:${ref.refId}`);
        return instances && instances.length > 0
          // reflinkNumInPage carried through so callers (the orphan
          // report's preview) can resolve just this one physical
          // instance's strokes, not every copy sharing this refId.
          ? instances.map(inst => ({page: inst.page, refId: ref.refId, reflinkNumInPage: inst.numInPage}))
          : [ref];
      });
      return {symbolId, refs: expandedRefs};
    })
    .sort((a, b) => Math.min(...a.refs.map(r => r.page)) - Math.min(...b.refs.map(r => r.page)));
  console.log(`${LOG} findOrphanedReferences: found ${groups.length} orphaned group(s), reportPage=${reportPage}, inconclusive=${stoppedDueToFailure}`);
  return {groups, reportPage, inconclusive: stoppedDueToFailure, defContentPagesById};
}

// Locate a generated report page by its title tag, without the rest of
// scanTags's symbol/ref/orphan bookkeeping (CR-002's usages report already
// has its data from the symbol table — sym.refs — it only needs to find its
// own previous report page to replace). Deliberately separate from
// scanTags/findOrphanedReferences: 'report' and 'usagesReport' pages must
// never be mistaken for each other (each report type only ever replaces its
// own prior page), so this takes the tag kind to look for explicitly.
export async function findReportPage(
  filePath: string,
  kind: 'report' | 'usagesReport',
): Promise<number | null> {
  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const total: number | null = typeof totalRes?.result === 'number' ? totalRes.result : null;
  if (total === null) return null;

  for (let page = 0; page < total; page++) {
    updateBusyText(`Scanning page ${page + 1} of ${total}…`);
    const res: any = await getElementsWithRetry(filePath, page);
    if (!res?.success) continue;
    const elements: any[] = res.result ?? [];
    if (elements.some(el => parseTag(el?.userData).kind === kind)) return page;
  }
  return null;
}

// Call at the start of every user-triggered operation. Returns the
// resulting table so callers don't have to read it again themselves
// (CR-007 — re-reading the same just-healed table redundantly cost an
// extra storage round-trip per caller).
// • If table is missing → rebuild from tag scan (transparent to user unless symbols found).
// • If table exists → run standard heal every time. Its stage-1 check
//   (B-013) costs one getElements call per unique page touched by a
//   symbol/ref (CR-007 — previously per symbol/ref regardless of page
//   sharing), not per note page — it's bounded by content volume, not
//   note length, so it's cheap enough to run on every call rather than
//   gating it to once per session (B-016: a once-per-session gate let a
//   mid-session deletion go unnoticed for the rest of the session).
//   Stage 2 (a full-note scan) still only triggers when something has
//   actually moved.
// REQ-142: the set of symbol ids the table currently considers live — used
// to tell a real tag match (still-existing symbol) apart from a stale one
// (the symbol's own def/defm ink is gone), so callers can treat the latter
// as ordinary, untagged ink instead of refusing/excluding it.
export function liveSymbolIds(table: SymbolTable): Set<string> {
  return new Set(table.symbols.map(s => s.id));
}

export async function ensureHealthy(
  filePath: string,
  opts?: {forceFullScan?: boolean},
): Promise<{table: SymbolTable; duplicateDefs: Map<string, number[]>; changed: boolean}> {
  const existing = await readTable(filePath);
  if (existing === null) {
    const {table: rebuilt, duplicateDefs} = await buildTableFromScan(filePath); // already a full scan; opts moot here
    if (rebuilt.symbols.length > 0) {
      await writeTable(filePath, rebuilt);
      alert(`Symbol table was missing and has been rebuilt: ${rebuilt.symbols.length} symbol(s) recovered.`);
    }
    return {table: rebuilt, duplicateDefs, changed: rebuilt.symbols.length > 0};
  }
  const {table: healed, duplicateDefs, changed} = await healTable(filePath, existing, opts);
  if (healed.symbols.length === 0) {
    // Mitigation for B-038: healTable's stage-1/stage-2 checks can end up
    // concluding every symbol is gone (root cause not yet confirmed —
    // possibly scanTags's STREAK_LIMIT terminating early on a large note,
    // possibly a genuine tag loss). A false "nothing found" here silently
    // orphans real content, which is far worse than the cost of one extra
    // defensive full-note scan before trusting an empty result.
    const {table: rebuilt, duplicateDefs: rebuiltDuplicateDefs} = await buildTableFromScan(filePath);
    if (rebuilt.symbols.length > 0) {
      await writeTable(filePath, rebuilt);
      console.warn(`${LOG} ensureHealthy: healTable found 0 symbols but a fresh rescan recovered ${rebuilt.symbols.length} — see B-038`);
      return {table: rebuilt, duplicateDefs: rebuiltDuplicateDefs, changed: true};
    }
  }
  return {table: healed, duplicateDefs, changed};
}

// Mint a fresh identity for one duplicate reflink element found sharing a
// tag with an already-known reference (CR-006: copy-pasted, not a genuine
// new insertion) — rewrites its own tag and every stroke its
// controlTrailNums lists to a new refId. Returns the new location for the
// caller to add to the symbol table; does not write the table itself, so
// it can't race with healTable's own single end-of-call write.
//
// The stroke-link and the strokes it covers must be modified in two
// separate modifyElements calls, not one combined batch — a single call
// mixing a link with the very strokes its own controlTrailNums references
// fails with error 502 ("Invalid element index for the link"), confirmed
// on-device; each modified alone succeeds (see SDK_DOC.md).
//
// Takes the page's already-fetched elements rather than reading them
// itself (CR-009) — `modifyElements` only rewrites `userData` on existing
// elements, never inserting/deleting, so `numInPage` stays valid across
// several duplicates on the same page: a caller disambiguating N
// duplicates that share a page only needs to fetch it once, not N times.
// Each duplicate's `controlTrailNums` targets a disjoint set of strokes,
// so mutations from one call are safely visible to the next without a
// re-fetch.
async function disambiguateDuplicateRef(
  filePath: string,
  symbolId: string,
  page: number,
  linkNumInPage: number,
  elements: any[],
  defPage: number,
): Promise<RefLocation | null> {
  const linkEl = elements.find(el => el.numInPage === linkNumInPage);
  const controlNums: number[] | undefined = linkEl?.link?.controlTrailNums;
  if (!linkEl || !controlNums) return null;

  const newRefId = makeRefId();
  const strokeEls = elements.filter(el => controlNums.includes(el.numInPage));

  // B-072: preserve each stroke's own kind — a padding dot (TD_REFPAD)
  // must stay TD_REFPAD after disambiguation, or the distinction that
  // keeps it out of a future recovery's captured ink silently erodes on
  // the next copy-paste.
  for (const el of strokeEls) {
    const wasPad = parseTag(el?.userData).kind === 'refpad';
    el.userData = wasPad ? buildRefPadTag(symbolId, newRefId) : buildRefTag(symbolId, newRefId);
  }
  const strokeModRes: any = await PluginFileAPI.modifyElements(filePath, page, strokeEls);
  if (!strokeModRes?.success) {
    console.error(`${LOG} disambiguateDuplicateRef: stroke modifyElements failed for ${symbolId} on page=${page}`, strokeModRes);
    return null;
  }

  // B-060: rebuild the link rather than relabeling it in place — a
  // copy-pasted duplicate's controlTrailNums-derived geometry isn't
  // trustworthy (native's copy-paste doesn't reliably relocate it), and
  // modifyElements is only proven here for userData edits, not link
  // geometry (same reasoning as repairMovedDefinitionLink above).
  const delRes: any = await PluginFileAPI.deleteElements(filePath, page, [linkEl.numInPage]);
  if (!delRes?.success) {
    console.error(`${LOG} disambiguateDuplicateRef: link delete failed for ${symbolId} on page=${page}`, delRes);
    return null;
  }
  const newLinkEl = await buildStrokeLinkEl(filePath, page, defPage, controlNums, symbolId, newRefId);
  if (!newLinkEl) return null;
  const insRes: any = await PluginFileAPI.insertElements(filePath, page, [newLinkEl]);
  if (!insRes?.success) {
    console.error(`${LOG} disambiguateDuplicateRef: link insert failed for ${symbolId} on page=${page}`, insRes);
    return null;
  }

  console.warn(`${LOG} disambiguateDuplicateRef: split duplicate ref for ${symbolId} on page=${page} → new refId=${newRefId}`);
  return {page, refId: newRefId};
}

// Rebuild one reference's stroke-link so it navigates to its symbol's
// current definition page (CR-015) — used when healTable's re-anchor scan
// (B-013) finds a definition has moved to a different page since the
// reference's link was created, leaving the link's own target stale.
// Deletes the stale link and inserts a freshly built one rather than
// rewriting its destination page in place: modifyElements is only proven
// here for userData edits (disambiguateDuplicateRef above), not link
// geometry, and per direction that class of in-place rewrite isn't to be
// trusted without cause.
// Takes the ref's own page elements (already fetched by the caller) to
// find the stale link without an extra read. Returns false — not a fatal
// error — if the link can't be located or rebuilt, so the caller can just
// leave it for a later heal pass to retry rather than treat it as fatal.
export async function repairMovedDefinitionLink(
  filePath: string,
  symbolId: string,
  refId: string,
  refPage: number,
  newDefPage: number,
  pageEls: any[],
): Promise<boolean> {
  const reflinkEl = pageEls.find(el => {
    const t = parseTag(el?.userData);
    return t.kind === 'reflink' && t.id === symbolId && t.refId === refId;
  });
  const controlNums: number[] | undefined = reflinkEl?.link?.controlTrailNums;
  if (!reflinkEl || !controlNums) return false;

  const delRes: any = await PluginFileAPI.deleteElements(filePath, refPage, [reflinkEl.numInPage]);
  if (!delRes?.success) {
    console.error(`${LOG} repairMovedDefinitionLink: delete failed for ${symbolId}:${refId} on page=${refPage}`, delRes);
    return false;
  }

  const newLinkEl = await buildStrokeLinkEl(filePath, refPage, newDefPage, controlNums, symbolId, refId);
  if (!newLinkEl) return false;
  const insRes: any = await PluginFileAPI.insertElements(filePath, refPage, [newLinkEl]);
  if (!insRes?.success) {
    console.error(`${LOG} repairMovedDefinitionLink: insert failed for ${symbolId}:${refId} on page=${refPage}`, insRes);
    return false;
  }

  console.warn(`${LOG} repairMovedDefinitionLink: repaired ${symbolId}:${refId} on page=${refPage} → defPage=${newDefPage}`);
  return true;
}

// REQ-130/131: called from the tap-to-navigate path (onMotionUp) when a
// reference's cached navigation target didn't pan out — before concluding
// the definition is gone, checks whether it exists elsewhere in the note
// and, if so, repairs just this one reference's link. Deliberately scoped
// to this single symbolId/refId rather than routing through healTable's
// full per-symbol loop, which would redundantly re-check every other
// symbol in the table for what is, at the tap call site, a single-ref
// question. Runs its own scanTags — a full-note read is unavoidable here,
// same cost model as findOrphanedReferences/healTable, but this function
// is only ever invoked from the already-rare "not found where expected"
// branch, never on the common tap path.
export async function resolveMovedDefinition(
  filePath: string,
  symbolId: string,
  refId: string,
  refPage: number,
  refPageEls: any[],
): Promise<{status: 'moved'; newDefPage: number} | {status: 'gone'} | {status: 'inconclusive'}> {
  const scan = await scanTags(filePath);
  if (scan.stoppedDueToFailure) return {status: 'inconclusive'};

  const sym = scan.symbolMap.get(symbolId);
  if (!sym) return {status: 'gone'};

  const newDefPage = sym.defPage;
  await repairMovedDefinitionLink(filePath, symbolId, refId, refPage, newDefPage, refPageEls);

  // Cache hygiene only — patch just this one symbol's defPage so the next
  // lookup agrees, without re-running healTable's disambiguation/orphan
  // logic for every other symbol in the table.
  const table = await getOrCreateTable(filePath);
  const record = table.symbols.find(s => s.id === symbolId);
  if (record) {
    record.defPage = newDefPage;
    await writeTable(filePath, table);
  }

  return {status: 'moved', newDefPage};
}

// Check every symbol in the table against the real file. For each symbol:
// - if its definition/refs aren't at their stored page, re-find them via a
//   full tag scan (B-013) before concluding they're deleted — the stored
//   page is only a hint and can go stale from anything that relocates
//   tagged content (page insert/delete anywhere before it, cut-paste, drag).
//   The scan (scanTags) runs at most once per call, memoized, regardless of
//   how many symbols/refs turn out to have moved.
// - only genuinely missing (not found anywhere in the scan either) →
//   removed silently (checkOrphanedRefs warns on affected pages for refs).
// - a ref whose reflink tag appears more than once (CR-006: copy-pasted
//   duplicate) gets the extra copies disambiguated into their own refs.
//   Same-page duplicates are caught cheaply (reusing the read already done
//   for the exists-check above); cross-page duplicates are only caught
//   when the full scan already ran for some other reason in this same
//   call — not forcing an eager full-note scan just for this, to preserve
//   the stage-1/stage-2 performance split this function is built around.
// Rewrites the table only if changes were made. Returns the healed table.
// `preloaded`, if given, is used instead of a fresh storage read (CR-007 —
// callers that already have the table from a prior ensureHealthy/read in
// the same gesture no longer force a redundant one here).
export async function healTable(
  filePath: string,
  preloaded?: SymbolTable,
  opts?: {forceFullScan?: boolean},
): Promise<{table: SymbolTable; duplicateDefs: Map<string, number[]>; changed: boolean}> {
  const table = preloaded ?? await getOrCreateTable(filePath);
  let changed = false;
  const survivingSymbols: SymbolRecord[] = [];

  let scan: ScanResult | null = null;
  const getScan = async (): Promise<ScanResult> => scan ?? (scan = await scanTags(filePath));
  // B-046/B-047: a reference copy-pasted onto a different page keeps its
  // original's refId until the full-note scan below runs — normally only
  // opportunistic (see DECISIONS.md), which is fine for most callers but
  // leaves redefine (renameAction.ts) and "Find Usages" (usagesReport.ts)
  // exposed, since both read sym.refs directly and need it exhaustive.
  // Forcing the scan here (rather than changing the default) keeps every
  // other caller on the cheap stage-1-only path.
  if (opts?.forceFullScan) await getScan();

  // One getElements call per unique page for the whole healTable call
  // (CR-007) — previously every def-check and every ref-check fetched
  // its page fresh, even when several symbols/refs shared a page.
  // Invalidated per-page after a disambiguation mutates that page (see
  // below) so a later lookup on the same page can't read stale tags.
  const pageCache = new Map<number, any[]>();
  // Pages whose fetch failed even after getElementsWithRetry's retries
  // (B-038) — an empty `[]` from getPageElements is otherwise
  // indistinguishable from a page that's genuinely empty, and callers
  // below must not treat "not found on a failed page" as proof of
  // deletion. Not cached across failures — a later call in this same
  // healTable invocation gets its own fresh retry attempt.
  const failedPages = new Set<number>();
  const getPageElements = async (page: number): Promise<any[]> => {
    const cached = pageCache.get(page);
    if (cached) return cached;
    const res: any = await getElementsWithRetry(filePath, page);
    if (!res?.success) {
      failedPages.add(page);
      return [];
    }
    failedPages.delete(page);
    const els: any[] = res.result ?? [];
    pageCache.set(page, els);
    return els;
  };

  // B-051: a page fetch can fail for two different reasons — transient
  // native flakiness (retry later, don't touch the record) or the page
  // index being permanently beyond the note's actual page count (e.g.
  // after pages were deleted elsewhere in the note — retrying can never
  // succeed). Distinguishing them needs the note's current total page
  // count; cached for the call, and left as effectively "unknown, assume
  // in range" (Infinity) if the lookup itself fails, so an inconclusive
  // total doesn't wrongly force anything — same caution as B-038.
  let totalPages: number | null = null;
  const getTotalPages = async (): Promise<number> => {
    if (totalPages !== null) return totalPages;
    const res: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
    const result: number = typeof res?.result === 'number' ? res.result : Infinity;
    totalPages = result;
    return result;
  };

  for (const sym of table.symbols) {
    let defPage = sym.defPage;
    // The ≝ marker alone (TD_DEFMARK) also counts as proof the definition
    // is intentionally still there — the erase-first redefine workflow
    // (SPEC.md) leaves only the marker on the page while the old ink is
    // erased and new ink is being written, and that must not read as
    // "deleted" (B-023). Both prefixes are checked against one fetch of
    // defPage (CR-007 — previously two separate fetches).
    const defPageEls = await getPageElements(defPage);
    let defFound = defPageEls.some(el =>
      typeof el?.userData === 'string' &&
      (el.userData.startsWith(`${TAG_DEF}${sym.id}`) || el.userData.startsWith(`${TAG_DEFMARK}${sym.id}`)));
    let rescanned: SymbolRecord | undefined;

    // A failed direct read of the symbol's own, unmoved defPage is
    // inconclusive, not proof the definition moved or was deleted (B-038)
    // — keep the record untouched this pass rather than risk a false
    // "not found" wiping real content.
    if (!defFound && failedPages.has(defPage)) {
      const total = await getTotalPages();
      if (defPage < total) {
        console.warn(`${LOG} healTable: symbol ${sym.id} defPage ${defPage} fetch failed — inconclusive, keeping as-is`);
        survivingSymbols.push(sym);
        continue;
      }
      // B-051: defPage is beyond the note's actual page count — this can
      // never succeed on retry, so it isn't genuinely inconclusive.
      // Fall through to the re-anchor scan below, same as a page that
      // fetched fine but simply didn't have the tag.
      console.warn(`${LOG} healTable: symbol ${sym.id} defPage ${defPage} is beyond the note's ${total} page(s) — falling through to re-anchor scan`);
    }

    if (!defFound) {
      const scanResult = await getScan();
      rescanned = scanResult.symbolMap.get(sym.id);
      if (rescanned) {
        defPage = rescanned.defPage;
        defFound = true;
        changed = true;
        console.warn(`${LOG} healTable: symbol ${sym.id} definition moved ${sym.defPage} → ${defPage}`);
      } else if (scanResult.stoppedDueToFailure) {
        // The full-note scan itself gave up early due to fetch failures —
        // "not found" here is inconclusive, not proof of deletion (B-038).
        console.warn(`${LOG} healTable: symbol ${sym.id} definition not found but scan was inconclusive — keeping as-is`);
        survivingSymbols.push(sym);
        continue;
      }
    }

    if (!defFound) {
      console.warn(`${LOG} healTable: symbol ${sym.id} definition missing — removing from table`);
      changed = true;
      continue;
    }

    // CR-015: this symbol's definition was just found on a different page
    // than the table had recorded — every reference's own navigation link
    // still points at the old page and needs rebuilding, once this loop
    // has settled the symbol's final ref list below.
    const defMoved = defPage !== sym.defPage;

    const validRefs: RefLocation[] = [];
    const newRefsToAdd: RefLocation[] = [];
    for (const ref of sym.refs) {
      let refPage = ref.page;
      let pageEls: any[] = await getPageElements(refPage);
      const refPrefix = `${TAG_REF}${sym.id}:${ref.refId}`;
      let refFound = pageEls.some(el => typeof el?.userData === 'string' && el.userData.startsWith(refPrefix));

      // Same inconclusive-fetch short-circuit as the def-check above: a
      // failed direct read of the ref's own, unmoved page is not proof it
      // moved or was deleted (B-038). Skip the duplicate-check too rather
      // than act on unread data — it'll be re-checked next heal pass.
      if (!refFound && failedPages.has(refPage)) {
        const total = await getTotalPages();
        if (refPage < total) {
          console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} page ${refPage} fetch failed — inconclusive, keeping as-is`);
          validRefs.push({page: refPage, refId: ref.refId});
          continue;
        }
        // B-051: same reasoning as the def branch above.
        console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} page ${refPage} is beyond the note's ${total} page(s) — falling through to re-anchor scan`);
      }

      if (!refFound) {
        const scanResult = await getScan();
        const symScan = rescanned ?? scanResult.symbolMap.get(sym.id);
        const movedRef = symScan?.refs.find(r => r.refId === ref.refId);
        if (movedRef) {
          refPage = movedRef.page;
          refFound = true;
          changed = true;
          console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} moved ${ref.page} → ${refPage}`);
          pageEls = await getPageElements(refPage);
        } else if (scanResult.stoppedDueToFailure) {
          console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} not found but scan was inconclusive — keeping as-is`);
          validRefs.push({page: refPage, refId: ref.refId});
          continue;
        }
      }

      if (!refFound) {
        changed = true;
        continue;
      }
      validRefs.push({page: refPage, refId: ref.refId});

      // Duplicate check: use the full scan's note-wide view if it already
      // ran this call (covers same- and cross-page duplicates precisely);
      // otherwise fall back to the cheap same-page-only check reusing the
      // page read above (no extra I/O, misses a duplicate on another page).
      const dupKey = `${sym.id}:${ref.refId}`;
      const dupEntries: Array<{page: number; numInPage: number}> = scan
        ? (scan.reflinksByTag.get(dupKey) ?? [])
        : pageEls
            .filter(el => { const t = parseTag(el?.userData); return t.kind === 'reflink' && t.id === sym.id && t.refId === ref.refId; })
            .map(el => ({page: refPage, numInPage: el.numInPage}));

      // Keep whichever entry is on refPage (the instance already confirmed
      // valid and pushed to validRefs above) untouched; disambiguate every
      // other one. Slicing off just the array's first element isn't safe
      // here — nothing guarantees that's the refPage entry specifically.
      let kept = false;
      const toDisambiguate = dupEntries.filter(e => {
        if (!kept && e.page === refPage) { kept = true; return false; }
        return true;
      });
      // CR-009: fetch each distinct page at most once here, even when
      // several duplicates share it (the common case: copy-pasting the
      // same reference many times onto one page) — getPageElements
      // returns the same cached array on repeat calls to the same page,
      // and disambiguateDuplicateRef mutates it in place, so later
      // duplicates on that page see earlier ones' rewrites for free.
      const touchedPages = new Set<number>();
      for (const extra of toDisambiguate) {
        const dupPageEls = await getPageElements(extra.page);
        touchedPages.add(extra.page);
        const newRef = await disambiguateDuplicateRef(filePath, sym.id, extra.page, extra.numInPage, dupPageEls, defPage);
        if (newRef) {
          newRefsToAdd.push(newRef);
          changed = true;
        }
      }
      // Every touched page's tags may have changed (or a partial mutation
      // may have been attempted and failed) — drop the cached read for
      // each so anything else touching it this call re-fetches fresh.
      for (const p of touchedPages) pageCache.delete(p);
    }

    // CR-015: repair every surviving ref's navigation link now that this
    // symbol's final ref list (including any just-disambiguated
    // duplicates, which still carry their original's stale link) is
    // settled. Only runs for a symbol whose definition actually moved
    // this call — the common case (nothing moved) pays nothing extra.
    if (defMoved) {
      const finalRefs = [...validRefs, ...newRefsToAdd];
      const repairedPages = new Set<number>();
      for (const ref of finalRefs) {
        const refPageEls = await getPageElements(ref.page);
        const repaired = await repairMovedDefinitionLink(filePath, sym.id, ref.refId, ref.page, defPage, refPageEls);
        if (repaired) repairedPages.add(ref.page);
      }
      for (const p of repairedPages) pageCache.delete(p);
    }

    survivingSymbols.push({...sym, defPage, refs: [...validRefs, ...newRefsToAdd]});
  }

  // B-048: only meaningful when the full scan actually ran this call (forced
  // or opportunistic) — otherwise there's nothing to report either way,
  // same as not checking.
  const duplicateDefs = scan ? computeDuplicateDefs(scan) : new Map<string, number[]>();

  if (changed) {
    const healed: SymbolTable = {v: SCHEMA_V, symbols: survivingSymbols};
    await writeTable(filePath, healed);
    return {table: healed, duplicateDefs, changed};
  }
  return {table, duplicateDefs, changed};
}
