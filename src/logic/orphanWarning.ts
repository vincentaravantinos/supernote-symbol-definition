import {PluginFileAPI, PluginCommAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES, TAG_DEF, TAG_REF, WARN_GLYPH, WARN_FONT_SIZE, WARN_SIZE} from '../constants';
import {PageSize} from '../model/types';
import {parseTag, buildWarnTag} from '../utils/tags';
import {serializeStroke, strokesBoundingBoxEMR} from '../utils/elementSerializer';
import {getOrCreateTable} from './symbolTable';
import {emrBboxToScreenRect} from './refRectCache';
import {updateBusyText} from './pickerBridge';

function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// CR-030: pageIdx/totalPages let the per-instance progress text below
// also name the page ordinal ("...on page X of Y"), mirroring the
// existing "reference N of M on page X of Y" pattern used by
// renameAction.ts/recoverOrphanAction.ts — the caller (generateOrphanReport)
// already knows these two numbers from its own page loop.
export async function checkOrphanedRefs(
  filePath: string,
  page: number,
  pageIdx: number,
  totalPages: number,
): Promise<void> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return;
  const elements: any[] = res.result ?? [];

  // B-042: group by reflink *instance* (its own numInPage +
  // controlTrailNums), not by the shared "symbolId:refId" tag — a
  // copy-pasted, not-yet-disambiguated duplicate carries the identical
  // tag on every copy (disambiguation only happens via "Use Symbol"/
  // "Define/Rename Symbol"'s healTable call, not here), so keying by tag
  // alone would merge every copy's strokes into a single warning instead
  // of one per physical copy.
  const strokesByNumInPage = new Map<number, any>();
  for (const el of elements) {
    if (parseTag(el?.userData).kind === 'ref') strokesByNumInPage.set(el.numInPage, el);
  }

  const covered = new Set<number>(); // numInPage of strokes claimed by a reflink instance
  const instances: Array<{symbolId: string; refId: string; strokes: any[]}> = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'reflink') continue;
    const controlNums: number[] = el?.link?.controlTrailNums ?? [];
    const strokes = controlNums.map(n => strokesByNumInPage.get(n)).filter((s): s is any => s !== undefined);
    if (strokes.length === 0) continue;
    for (const n of controlNums) covered.add(n);
    instances.push({symbolId: tag.id, refId: tag.refId, strokes});
  }
  // Fallback for a "ref"-tagged stroke not claimed by any reflink above
  // (shouldn't normally happen — every reference is created with both —
  // kept so a warning is never silently dropped): group these old-style,
  // by shared tag.
  const fallbackByTag = new Map<string, {symbolId: string; refId: string; strokes: any[]}>();
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'ref' || covered.has(el.numInPage)) continue;
    const key = `${tag.id}:${tag.refId}`;
    const entry = fallbackByTag.get(key) ?? {symbolId: tag.id, refId: tag.refId, strokes: []};
    entry.strokes.push(el);
    fallbackByTag.set(key, entry);
  }
  instances.push(...fallbackByTag.values());

  if (instances.length === 0) return;

  const table = await getOrCreateTable(filePath);
  const toWarn: Array<{symbolId: string; refId: string; strokes: any[]}> = [];
  const defExistsCache = new Map<string, boolean>();

  for (const {symbolId, refId, strokes} of instances) {
    const sym = table.symbols.find(s => s.id === symbolId);
    if (!sym) {
      toWarn.push({symbolId, refId, strokes});
      continue;
    }

    let defExists = defExistsCache.get(symbolId);
    if (defExists === undefined) {
      defExists = await hasDefOnDisk(filePath, sym.defPage, symbolId);
      defExistsCache.set(symbolId, defExists);
    }
    if (!defExists) {
      toWarn.push({symbolId, refId, strokes});
    }
  }

  if (toWarn.length === 0) return;

  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  // B-042: "already warned" can no longer be a tag-based lookup — the
  // warn tag (like the ref tag) is identical across a duplicate's
  // copies, so it can't tell which physical copy it belongs to. Check by
  // spatial proximity instead: an existing warning positioned at (or
  // very near) where a candidate instance's own warning would go counts
  // as already covering it.
  const existingWarnPositions: Array<{left: number; top: number}> = [];
  for (const el of elements) {
    if (parseTag(el?.userData).kind === 'warn' && el?.textBox?.textRect) {
      existingWarnPositions.push({left: el.textBox.textRect.left, top: el.textBox.textRect.top});
    }
  }

  let inserted = 0;
  let warnIdx = 0;
  for (const {symbolId, refId, strokes} of toWarn) {
    warnIdx++;
    updateBusyText(`Marking orphan ${warnIdx} of ${toWarn.length} (page ${pageIdx} of ${totalPages} pages with orphans)…`);
    const ok = await insertWarnText(filePath, page, symbolId, refId, strokes, pageSize, existingWarnPositions);
    if (ok) inserted++;
  }

  if (inserted > 0) {
    await PluginCommAPI.reloadFile();
    console.log(`${LOG} checkOrphanedRefs: placed ${inserted} warning(s) on page=${page}`);
  }
}

// CR-019: mark exactly one already-identified orphaned reference instance
// (found via refRectCache's hitTestOrphan), instead of scanning the whole
// page for every orphan on it. `strokeNumInPages`, when supplied, comes
// from a reflink's own controlTrailNums and identifies one physical
// instance precisely (needed since an undisambiguated duplicate can
// share a refId across several copies).
//
// REQ-053: when omitted, this is the fallback path — a reference whose
// cached classification said "valid" turned out stale (the definition
// isn't really there), so there's no already-resolved instance to hand
// in. Falls back to grouping every stroke tagged with this symbolId:refId
// on the page, the same coarser-grained approach the pre-B-042
// mechanism used everywhere — acceptable here since this fallback is
// itself already a rare recovery case, not the primary per-instance-
// precise trigger.
export async function markOrphanInstance(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
  strokeNumInPages?: number[],
): Promise<void> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return;
  const elements: any[] = res.result ?? [];

  let strokes: any[];
  if (strokeNumInPages) {
    const numSet = new Set(strokeNumInPages);
    strokes = elements.filter(el => numSet.has(el?.numInPage));
  } else {
    const prefix = `${TAG_REF}${symbolId}:${refId}`;
    strokes = elements.filter(el => typeof el?.userData === 'string' && el.userData.startsWith(prefix));
  }
  if (strokes.length === 0) return;

  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  const existingWarnPositions: Array<{left: number; top: number}> = [];
  for (const el of elements) {
    if (parseTag(el?.userData).kind === 'warn' && el?.textBox?.textRect) {
      existingWarnPositions.push({left: el.textBox.textRect.left, top: el.textBox.textRect.top});
    }
  }

  const ok = await insertWarnText(filePath, page, symbolId, refId, strokes, pageSize, existingWarnPositions);
  if (ok) {
    await PluginCommAPI.reloadFile();
    console.log(`${LOG} markOrphanInstance: placed warning for ${symbolId}:${refId} on page=${page}`);
  }
}

async function hasDefOnDisk(filePath: string, defPage: number, symbolId: string): Promise<boolean> {
  const res: any = await getElements(filePath, defPage);
  if (!res?.success) return false;
  const prefix = TAG_DEF + symbolId;
  return (res.result ?? []).some(
    (el: any) => typeof el?.userData === 'string' && el.userData.startsWith(prefix),
  );
}

// A new warning within this many px of an existing one (in both axes) is
// treated as already covering the same spot (B-042) — the tag itself
// can't distinguish which physical copy of a duplicate it belongs to, so
// position is the only available signal for "already warned."
const WARN_PROXIMITY_PX = 20;

export async function insertWarnText(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
  refStrokes: any[],
  pageSize: PageSize,
  existingWarnPositions: Array<{left: number; top: number}>,
): Promise<boolean> {
  const serialized = await Promise.all(refStrokes.map(el => serializeStroke(el)));
  const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
  if (!emrBbox) return false;

  const pageMaxX = valid[0]?.srcMaxX || PointUtils.getRealMaxX(pageSize);
  const pageMaxY = valid[0]?.srcMaxY || PointUtils.getRealMaxY(pageSize);
  const screenRect = emrBboxToScreenRect(emrBbox, pageSize, pageMaxX, pageMaxY);

  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const left = Math.round(Math.min(W - WARN_SIZE, Math.max(0, screenRect.right)));
  const top  = Math.round(Math.min(H - WARN_SIZE, Math.max(0, screenRect.top - WARN_SIZE / 2)));

  const alreadyWarned = existingWarnPositions.some(
    p => Math.abs(p.left - left) <= WARN_PROXIMITY_PX && Math.abs(p.top - top) <= WARN_PROXIMITY_PX,
  );
  if (alreadyWarned) return false;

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
  // So a second instance later in the same call (e.g. another duplicate
  // copy processed right after) also sees this one as already covered.
  existingWarnPositions.push({left, top});
  return true;
}
