import {PluginFileAPI} from 'sn-plugin-lib';
import {LOG, SCHEMA_V} from '../constants';
import {SymbolTable, SymbolRecord, RefLocation, OrphanGroup} from '../model/types';
import {parseTag} from '../utils/tags';
import {readStorageJson, writeStorageJson} from '../utils/fileStorage';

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

// Scan all pages for SD_DEF / SD_REF strokes and reconstruct a SymbolTable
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

interface ScanResult {
  symbolMap: Map<string, SymbolRecord>;
  pendingRefs: Map<string, RefLocation[]>; // refs whose def was never found
  reportPage: number | null; // page holding the orphan-report title marker, if any
}

export async function scanTags(filePath: string): Promise<ScanResult> {
  const symbolMap = new Map<string, SymbolRecord>();
  const pendingRefs = new Map<string, RefLocation[]>(); // refs seen before their def
  let reportPage: number | null = null;
  const MAX_PAGES = 100;
  const STREAK_LIMIT = 3;
  let emptyStreak = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    const res: any = await getElementsTimeout(filePath, page);
    if (!res?.success) {
      if (++emptyStreak >= STREAK_LIMIT) break;
      continue;
    }
    let foundTag = false;
    for (const el of (res.result ?? []) as any[]) {
      const tag = parseTag(el?.userData);
      if (tag.kind === 'def') {
        foundTag = true;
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
      } else if (tag.kind === 'report') {
        foundTag = true;
        reportPage = page;
      } else if (tag.kind === 'defm' || tag.kind === 'table' || tag.kind === 'hl') {
        foundTag = true;
      }
    }
    emptyStreak = foundTag ? 0 : emptyStreak + 1;
    if (emptyStreak >= STREAK_LIMIT) break;
  }

  return {symbolMap, pendingRefs, reportPage};
}

async function buildTableFromScan(filePath: string): Promise<SymbolTable> {
  const {symbolMap} = await scanTags(filePath);
  const symbols = Array.from(symbolMap.values());
  console.log(`${LOG} buildTableFromScan: found ${symbols.length} symbol(s)`);
  return {v: SCHEMA_V, symbols};
}

// Full-note scan for references whose symbol id has no matching definition
// anywhere in the note. Independent of the persisted table (which drops an
// orphaned symbol's ref list once healed) — reads tags directly off pages.
// Also surfaces the existing orphan-report page (if any), found in the same
// scan pass, so callers don't need a second full-note scan to locate it.
export async function findOrphanedReferences(
  filePath: string,
): Promise<{groups: OrphanGroup[]; reportPage: number | null}> {
  const {pendingRefs, reportPage} = await scanTags(filePath);
  const groups = Array.from(pendingRefs.entries())
    .map(([symbolId, refs]) => ({symbolId, refs}))
    .sort((a, b) => Math.min(...a.refs.map(r => r.page)) - Math.min(...b.refs.map(r => r.page)));
  console.log(`${LOG} findOrphanedReferences: found ${groups.length} orphaned group(s), reportPage=${reportPage}`);
  return {groups, reportPage};
}

// Call at the start of every user-triggered operation.
// • If table is missing → rebuild from tag scan (transparent to user unless symbols found).
// • If table exists → run standard heal every time. Its stage-1 check
//   (B-013) costs one getElements call per symbol/ref, not per page — it's
//   bounded by content volume, not note length, so it's cheap enough to
//   run on every call rather than gating it to once per session (B-016:
//   a once-per-session gate let a mid-session deletion go unnoticed for
//   the rest of the session). Stage 2 (a full-note scan) still only
//   triggers when something has actually moved.
export async function ensureHealthy(filePath: string): Promise<void> {
  const existing = await readTable(filePath);
  if (existing === null) {
    const rebuilt = await buildTableFromScan(filePath);
    if (rebuilt.symbols.length > 0) {
      await writeTable(filePath, rebuilt);
      alert(`Symbol table was missing and has been rebuilt: ${rebuilt.symbols.length} symbol(s) recovered.`);
    }
    return;
  }
  await healTable(filePath);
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
// Rewrites the table only if changes were made. Returns the healed table.
export async function healTable(filePath: string): Promise<SymbolTable> {
  const table = await getOrCreateTable(filePath);
  let changed = false;
  const survivingSymbols: SymbolRecord[] = [];

  let scan: ScanResult | null = null;
  const getScan = async (): Promise<ScanResult> => scan ?? (scan = await scanTags(filePath));

  for (const sym of table.symbols) {
    let defPage = sym.defPage;
    // The ≝ marker alone (SD_DEFMARK) also counts as proof the definition
    // is intentionally still there — the erase-first redefine workflow
    // (SPEC.md) leaves only the marker on the page while the old ink is
    // erased and new ink is being written, and that must not read as
    // "deleted" (B-023).
    let defFound = (await hasTaggedStroke(filePath, defPage, `SD_DEF:${sym.id}`))
      || (await hasTaggedStroke(filePath, defPage, `SD_DEFMARK:${sym.id}`));
    let rescanned: SymbolRecord | undefined;

    if (!defFound) {
      rescanned = (await getScan()).symbolMap.get(sym.id);
      if (rescanned) {
        defPage = rescanned.defPage;
        defFound = true;
        changed = true;
        console.warn(`${LOG} healTable: symbol ${sym.id} definition moved ${sym.defPage} → ${defPage}`);
      }
    }

    if (!defFound) {
      console.warn(`${LOG} healTable: symbol ${sym.id} definition missing — removing from table`);
      changed = true;
      continue;
    }

    const validRefs: RefLocation[] = [];
    for (const ref of sym.refs) {
      let refPage = ref.page;
      let refFound = await hasTaggedStroke(filePath, refPage, `SD_REF:${sym.id}:${ref.refId}`);
      if (!refFound) {
        const symScan = rescanned ?? (await getScan()).symbolMap.get(sym.id);
        const movedRef = symScan?.refs.find(r => r.refId === ref.refId);
        if (movedRef) {
          refPage = movedRef.page;
          refFound = true;
          changed = true;
          console.warn(`${LOG} healTable: symbol ${sym.id} ref ${ref.refId} moved ${ref.page} → ${refPage}`);
        }
      }
      if (refFound) validRefs.push({page: refPage, refId: ref.refId});
      else changed = true;
    }
    survivingSymbols.push({...sym, defPage, refs: validRefs});
  }

  if (changed) {
    const healed: SymbolTable = {v: SCHEMA_V, symbols: survivingSymbols};
    await writeTable(filePath, healed);
    return healed;
  }
  return table;
}

// Returns true if any element on the page has userData starting with prefix.
async function hasTaggedStroke(filePath: string, page: number, prefix: string): Promise<boolean> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return false;
  const elements: any[] = res.result ?? [];
  return elements.some(el => typeof el?.userData === 'string' && el.userData.startsWith(prefix));
}
