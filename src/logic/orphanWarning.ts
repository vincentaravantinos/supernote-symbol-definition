import {PluginFileAPI, PluginCommAPI} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG, ELEMENT_TYPES, TAG_DEF, WARN_GLYPH, WARN_FONT_SIZE, WARN_SIZE} from '../constants';
import {PageSize} from '../model/types';
import {parseTag, buildWarnTag, buildRefLinkTag, makeRefId} from '../utils/tags';
import {serializeStroke, strokesBoundingBoxEMR, emrBboxToScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {getOrCreateTable, retagRefStrokes} from './symbolTable';
import {invalidatePage} from './refRectCache';
import {updateBusyText} from './pickerBridge';
import {getElements} from './resolve';

// One reference copy on a page: its link (if any) and its own ink.
interface RefInstance {
  symbolId: string;
  refId: string;
  reflinkNumInPage?: number;
  controlNums: number[];
  strokes: any[];
}

// B-093: the one rule for "a reference's own ink" when placing a ⚠ —
// per link, the strokes its controlTrailNums lists, real reference ink
// only (the TD_REFPAD padding dot sits ~106px off and would move the
// marker). Every marking path uses this, so a reference's ⚠ always lands
// in the same place.
export function refInstancesOnPage(elements: any[]): RefInstance[] {
  const refStrokes = new Map<number, any>();
  for (const el of elements) {
    if (parseTag(el?.userData).kind === 'ref') refStrokes.set(el.numInPage, el);
  }
  const covered = new Set<number>();
  const instances: RefInstance[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'reflink') continue;
    const controlNums: number[] = el?.link?.controlTrailNums ?? [];
    const strokes = controlNums.map(n => refStrokes.get(n)).filter((s): s is any => s !== undefined);
    if (strokes.length === 0) continue;
    for (const n of controlNums) covered.add(n);
    instances.push({symbolId: tag.id, refId: tag.refId, reflinkNumInPage: el.numInPage, controlNums, strokes});
  }
  // A "ref" stroke no link claims (shouldn't normally happen — every
  // reference is created with both) — grouped by tag, so a warning is
  // never silently dropped.
  const byTag = new Map<string, RefInstance>();
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'ref' || covered.has(el.numInPage)) continue;
    const key = `${tag.id}:${tag.refId}`;
    const entry = byTag.get(key) ?? {symbolId: tag.id, refId: tag.refId, controlNums: [], strokes: []};
    entry.strokes.push(el);
    byTag.set(key, entry);
  }
  instances.push(...byTag.values());
  return instances;
}

// B-093 (B-042 case): a reference copy-pasted by hand carries the same
// symbolId:refId as the original, so a ⚠'s tag couldn't say which copy it
// belongs to. Before marking, every copy except the oldest (lowest link
// numInPage — a paste appends) gets a fresh refId: its strokes, then its
// link's tag in a separate call (SDK_DOC: a link and its own strokes in
// one modifyElements fails). The oldest keeps the id, and with it any ⚠
// already placed for it. Same page only: a ⚠ belongs to one page.
// Mutates `instances` (and `elements`) in place. Returns true if anything
// was rewritten.
async function splitSharedRefIds(filePath: string, page: number, elements: any[], instances: RefInstance[]): Promise<boolean> {
  const byKey = new Map<string, RefInstance[]>();
  for (const inst of instances) {
    if (inst.reflinkNumInPage === undefined) continue;
    const key = `${inst.symbolId}:${inst.refId}`;
    byKey.set(key, [...(byKey.get(key) ?? []), inst]);
  }
  let changed = false;
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.reflinkNumInPage! - b.reflinkNumInPage!);
    for (const inst of group.slice(1)) {
      const newRefId = makeRefId();
      if (!(await retagRefStrokes(filePath, page, elements, inst.controlNums, inst.symbolId, newRefId))) continue;
      const linkEl = elements.find(el => el.numInPage === inst.reflinkNumInPage);
      linkEl.userData = buildRefLinkTag(inst.symbolId, newRefId);
      const res: any = await PluginFileAPI.modifyElements(filePath, page, [linkEl]);
      if (!res?.success) console.error(`${LOG} splitSharedRefIds: link modifyElements failed on page=${page}`, res);
      console.warn(`${LOG} splitSharedRefIds: copy of ${inst.symbolId}:${inst.refId} on page=${page} → ${newRefId}`);
      inst.refId = newRefId;
      changed = true;
    }
  }
  if (changed) invalidatePage(page);
  return changed;
}

// B-093: the single path that places orphan ⚠ markers. Reads the page
// once, resolves each reference's ink with refInstancesOnPage, keeps the
// instances `select` picks, gives their same-page copies their own ids,
// then marks each — unless a ⚠ tagged for its symbolId:refId is already
// there (REQ-052).
async function markOrphansOnPage(
  filePath: string,
  page: number,
  select: (inst: RefInstance) => boolean | Promise<boolean>,
  progress?: (i: number, n: number) => void,
): Promise<number> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return 0;
  const elements: any[] = res.result ?? [];
  const instances = refInstancesOnPage(elements);
  if (instances.length === 0) return 0;
  const toWarn: RefInstance[] = [];
  for (const inst of instances) {
    if (await select(inst)) toWarn.push(inst);
  }
  if (toWarn.length === 0) return 0;
  // Only orphans' copies are split here; a live term's copies are
  // healTable's job (it also records the new id in the table).
  const toSplitKeys = new Set(toWarn.map(i => `${i.symbolId}:${i.refId}`));
  const split = await splitSharedRefIds(filePath, page, elements,
    instances.filter(i => toSplitKeys.has(`${i.symbolId}:${i.refId}`)));

  const warned = new Set<string>();
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind === 'warn') warned.add(`${tag.id}:${tag.refId}`);
  }

  let inserted = 0;
  const pageSize = await getPageSizeOrDefault(filePath, page);
  for (let i = 0; i < toWarn.length; i++) {
    progress?.(i + 1, toWarn.length);
    const {symbolId, refId, strokes} = toWarn[i];
    const key = `${symbolId}:${refId}`;
    if (warned.has(key)) continue;
    if (await insertWarnText(filePath, page, symbolId, refId, strokes, pageSize)) {
      warned.add(key);
      inserted++;
    }
  }
  if (inserted > 0 || split) await reloadNote();
  return inserted;
}

// CR-030: pageIdx/totalPages let the per-instance progress text below
// also name the page ordinal ("...on page X of Y"), mirroring the
// existing "reference N of M on page X of Y" pattern used by
// renameAction.ts/recoverOrphanAction.ts — the caller (resultLists.ts's
// gatherOrphans) already knows these two numbers from its own page loop.
export async function checkOrphanedRefs(
  filePath: string,
  page: number,
  pageIdx: number,
  totalPages: number,
): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const defExistsCache = new Map<string, boolean>();
  const isOrphan = async ({symbolId}: RefInstance): Promise<boolean> => {
    const sym = table.symbols.find(s => s.id === symbolId);
    if (!sym) return true;
    let defExists = defExistsCache.get(symbolId);
    if (defExists === undefined) {
      defExists = await hasDefOnDisk(filePath, sym.defPage, symbolId);
      defExistsCache.set(symbolId, defExists);
    }
    return !defExists;
  };
  const inserted = await markOrphansOnPage(filePath, page, isOrphan, (i, n) =>
    updateBusyText(`Marking orphan ${i} of ${n} (page ${pageIdx} of ${totalPages} pages with orphans)…`));
  if (inserted > 0) console.log(`${LOG} checkOrphanedRefs: placed ${inserted} warning(s) on page=${page}`);
}

// CR-019/B-093: mark one tapped orphaned reference. `reflinkNumInPage`
// (from refRectCache's hitTestOrphan) pins the exact copy. Without it —
// REQ-053's "term found gone" tap, whose hit came from the live-reference
// cache — every copy that carried this symbolId:refId is marked (one,
// unless hand-pasted copies shared it).
export async function markOrphanInstance(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
  reflinkNumInPage?: number,
): Promise<void> {
  const inserted = await markOrphansOnPage(filePath, page, inst =>
    reflinkNumInPage !== undefined
      ? inst.reflinkNumInPage === reflinkNumInPage
      : inst.symbolId === symbolId && inst.refId === refId);
  if (inserted > 0) console.log(`${LOG} markOrphanInstance: placed warning for ${symbolId}:${refId} on page=${page}`);
}

async function hasDefOnDisk(filePath: string, defPage: number, symbolId: string): Promise<boolean> {
  const res: any = await getElements(filePath, defPage);
  if (!res?.success) return false;
  const prefix = TAG_DEF + symbolId;
  return (res.result ?? []).some(
    (el: any) => typeof el?.userData === 'string' && el.userData.startsWith(prefix),
  );
}

// Insert one ⚠ text box beside a reference's ink, tagged with its
// symbolId:refId. Called only from markOrphansOnPage, which has already
// checked by tag that this reference has no ⚠ yet (B-093).
async function insertWarnText(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
  refStrokes: any[],
  pageSize: PageSize,
): Promise<boolean> {
  const serialized = await Promise.all(refStrokes.map(el => serializeStroke(el)));
  const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
  if (!emrBbox) return false;

  const screenRect = emrBboxToScreenRect(emrBbox, pageSize);

  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const left = Math.round(Math.min(W - WARN_SIZE, Math.max(0, screenRect.right)));
  const top  = Math.round(Math.min(H - WARN_SIZE, Math.max(0, screenRect.top - WARN_SIZE / 2)));

  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!cr?.success || !cr.result) return false;

  const el: any = cr.result;
  el.textBox = {
    fontSize: WARN_FONT_SIZE,
    textContentFull: WARN_GLYPH,
    textRect: {left, top, right: left + WARN_SIZE, bottom: top + WARN_SIZE},
    textAlign: 0,
    textBold: 0,
    textItalics: 0,
    textFrameWidthType: 0,
    textFrameStyle: 0,
    textEditable: 0,
  };
  el.userData = buildWarnTag(symbolId, refId);
  el.pageNum = page;

  const insRes: any = await PluginFileAPI.insertElements(filePath, page, [el]);
  if (!insRes?.success) {
    console.error(`${LOG} insertWarnText: insertElements failed`, insRes);
    return false;
  }
  return true;
}
