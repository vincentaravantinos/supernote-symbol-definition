import {PluginFileAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {PageSize} from '../model/types';
import {parseTag} from '../utils/tags';
import {serializeStroke, strokesBoundingBoxEMR} from '../utils/elementSerializer';
import {getOrCreateTable} from './symbolTable';

// ---- types ------------------------------------------------------------------

export interface RefCacheEntry {
  symbolId: string;
  refId: string;
  defPage: number;
  filePath: string;
  // Screen-space bounding rect (integer px) for touch hit-testing
  screenLeft: number;
  screenTop: number;
  screenRight: number;
  screenBottom: number;
}

// CR-019: a candidate for per-tap orphan marking — a reference whose
// symbol had no table entry as of this page's last cache load ("orphaned"
// for this feature's purposes; see DECISIONS.md for the staleness
// tolerance this accepts). Identified per physical instance (its own
// reflink's numInPage + the exact strokes it covers), not by refId alone
// — a duplicate orphaned instance sharing a refId is never disambiguated
// (healTable only processes symbols still in the table), so grouping by
// refId here would merge separate physical copies together.
export interface OrphanCacheEntry {
  symbolId: string;
  refId: string;
  reflinkNumInPage: number;
  strokeNumInPages: number[];
  screenLeft: number;
  screenTop: number;
  screenRight: number;
  screenBottom: number;
}

// CR-025: a symbol's own ink (def/defm-tagged strokes), for the "tap the
// symbol directly" trigger (REQ-109/110). Self-contained (tag-only) —
// unlike RefCacheEntry/OrphanCacheEntry, no table cross-reference is
// needed: any def/defm-tagged stroke found is unconditionally a
// legitimate hit target.
export interface DefCacheEntry {
  symbolId: string;
  screenLeft: number;
  screenTop: number;
  screenRight: number;
  screenBottom: number;
}

// ---- EMR → screen conversion ------------------------------------------------

// From SDK_DOC (lassoElements section):
//   screen.x = (W-1) - emrY * (W-1) / pageMaxY
//   screen.y =  emrX * (H-1) / pageMaxX
// EMR x-axis maps to screen y-axis; EMR y-axis maps to screen x-axis (swapped).
export function emrBboxToScreenRect(
  bbox: {minX: number; minY: number; maxX: number; maxY: number},
  pageSize: PageSize,
  pageMaxX: number,
  pageMaxY: number,
  padding = 0,
): {left: number; top: number; right: number; bottom: number} {
  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  return {
    left:   clamp(W - (bbox.maxY + padding) * W / pageMaxY, 0, W),
    right:  clamp(W - (bbox.minY - padding) * W / pageMaxY, 0, W),
    top:    clamp((bbox.minX - padding) * H / pageMaxX, 0, H),
    bottom: clamp((bbox.maxX + padding) * H / pageMaxX, 0, H),
  };
}

// ---- module-level cache -----------------------------------------------------

const _cache: Map<number, RefCacheEntry[]> = new Map();
const _orphanCache: Map<number, OrphanCacheEntry[]> = new Map();
const _defCache: Map<number, DefCacheEntry[]> = new Map();
const _loaded: Set<number> = new Set();

export function cacheRefRect(page: number, entry: RefCacheEntry): void {
  const entries = _cache.get(page) ?? [];
  // Replace existing entry with same refId, or append.
  const idx = entries.findIndex(e => e.refId === entry.refId);
  if (idx >= 0) entries[idx] = entry;
  else entries.push(entry);
  _cache.set(page, entries);
}

function cacheOrphanRect(page: number, entry: OrphanCacheEntry): void {
  const entries = _orphanCache.get(page) ?? [];
  entries.push(entry);
  _orphanCache.set(page, entries);
}

function cacheDefRect(page: number, entry: DefCacheEntry): void {
  const entries = _defCache.get(page) ?? [];
  entries.push(entry);
  _defCache.set(page, entries);
}

export function hitTest(page: number, x: number, y: number): RefCacheEntry | null {
  const entries = _cache.get(page);
  if (!entries) return null;
  for (const e of entries) {
    if (x >= e.screenLeft && x <= e.screenRight && y >= e.screenTop && y <= e.screenBottom) {
      return e;
    }
  }
  return null;
}

// CR-019: checked by onMotionUp only after hitTest itself misses.
export function hitTestOrphan(page: number, x: number, y: number): OrphanCacheEntry | null {
  const entries = _orphanCache.get(page);
  if (!entries) return null;
  for (const e of entries) {
    if (x >= e.screenLeft && x <= e.screenRight && y >= e.screenTop && y <= e.screenBottom) {
      return e;
    }
  }
  return null;
}

// CR-025: checked by onMotionUp only after hitTest and hitTestOrphan both miss.
export function hitTestDef(page: number, x: number, y: number): DefCacheEntry | null {
  const entries = _defCache.get(page);
  if (!entries) return null;
  for (const e of entries) {
    if (x >= e.screenLeft && x <= e.screenRight && y >= e.screenTop && y <= e.screenBottom) {
      return e;
    }
  }
  return null;
}

export function invalidatePage(page: number): void {
  _cache.delete(page);
  _orphanCache.delete(page);
  _defCache.delete(page);
  _loaded.delete(page);
}

// B-054 extension: called after an operation that already forced a
// full-note tag scan (Redefine/Assign/Find Usages) — piggybacks on that
// existing cost to also clear every currently-cached page's hit-rects,
// so ink moved by hand with no plugin action in between (which nothing
// else invalidates) gets picked up fresh on the next tap anywhere.
export function invalidateAllLoadedPages(): void {
  for (const page of Array.from(_loaded)) invalidatePage(page);
}

// ---- lazy rebuild -----------------------------------------------------------

// getElements arg order is reversed — local wrapper.
function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// Scan a page's SD_REF strokes and populate the cache. Called automatically
// on the first ACTION_DOWN on a previously-unseen page.
export async function ensurePageLoaded(filePath: string, page: number): Promise<void> {
  if (_loaded.has(page)) return;
  _loaded.add(page);

  const res: any = await getElements(filePath, page);
  if (!res?.success) return;
  const elements: any[] = res.result ?? [];

  // Build a map from refId → all strokes belonging to that ref, and a
  // parallel numInPage → stroke map (CR-019: needed to resolve a
  // reflink's own controlTrailNums to its exact instance's strokes,
  // independent of whether refId is shared by an undisambiguated
  // duplicate).
  const byRef: Map<string, {symbolId: string; strokes: any[]}> = new Map();
  const strokesByNumInPage: Map<number, any> = new Map();
  let hasDefInk = false; // CR-025: a page can hold a symbol's own ink with no local references to it
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'def' || tag.kind === 'defm') hasDefInk = true;
    if (tag.kind !== 'ref') continue;
    const {id: symbolId, refId} = tag;
    const bucket = byRef.get(refId) ?? {symbolId, strokes: []};
    bucket.strokes.push(el);
    byRef.set(refId, bucket);
    strokesByNumInPage.set(el.numInPage, el);
  }

  if (byRef.size === 0 && !hasDefInk) return;

  // Build symbolId → defPage map from the table (one lookup).
  const table = await getOrCreateTable(filePath);
  const defPageOf: Map<string, number> = new Map(
    table.symbols.map(s => [s.id, s.defPage]),
  );

  // Get page size (for EMR → screen conversion).
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  for (const [refId, {symbolId, strokes}] of byRef) {
    const defPage = defPageOf.get(symbolId);
    if (defPage === undefined) continue;

    // Use the first stroke's maxX/maxY as the page's true EMR range.
    const pageMaxX: number = strokes[0].maxX ?? PointUtils.getRealMaxX(pageSize);
    const pageMaxY: number = strokes[0].maxY ?? PointUtils.getRealMaxY(pageSize);

    // Drain stroke points to compute the exact EMR bounding box.
    const serialized = await Promise.all(strokes.map(el => serializeStroke(el)));
    const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
    const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
    if (!emrBbox) {
      console.warn(`${LOG} refRectCache: empty bbox for ref=${refId}, skipping`);
      continue;
    }

    const screenRect = emrBboxToScreenRect(emrBbox, pageSize, pageMaxX, pageMaxY, 300);
    cacheRefRect(page, {
      symbolId, refId, defPage, filePath,
      screenLeft: screenRect.left, screenTop: screenRect.top,
      screenRight: screenRect.right, screenBottom: screenRect.bottom,
    });
  }

  // CR-019: orphan candidates — reflinks whose symbol has no table entry.
  // Grouped per reflink instance (its own controlTrailNums), not by
  // refId, since an undisambiguated duplicate orphan shares its refId
  // across physical copies.
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'reflink') continue;
    if (defPageOf.get(tag.id) !== undefined) continue; // not orphaned

    const controlNums: number[] = el?.link?.controlTrailNums ?? [];
    const strokes = controlNums.map(n => strokesByNumInPage.get(n)).filter((s): s is any => s !== undefined);
    if (strokes.length === 0) continue;

    const pageMaxX: number = strokes[0].maxX ?? PointUtils.getRealMaxX(pageSize);
    const pageMaxY: number = strokes[0].maxY ?? PointUtils.getRealMaxY(pageSize);
    const serialized = await Promise.all(strokes.map(s => serializeStroke(s)));
    const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
    const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
    if (!emrBbox) continue;

    const screenRect = emrBboxToScreenRect(emrBbox, pageSize, pageMaxX, pageMaxY, 300);
    cacheOrphanRect(page, {
      symbolId: tag.id, refId: tag.refId, reflinkNumInPage: el.numInPage,
      strokeNumInPages: controlNums,
      screenLeft: screenRect.left, screenTop: screenRect.top,
      screenRight: screenRect.right, screenBottom: screenRect.bottom,
    });
  }

  // CR-025: a symbol's own ink (def/defm), for the "tap the symbol
  // directly" trigger — self-contained, no table cross-reference needed.
  const byDefSymbol: Map<string, any[]> = new Map();
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'def' && tag.kind !== 'defm') continue;
    const strokes = byDefSymbol.get(tag.id) ?? [];
    strokes.push(el);
    byDefSymbol.set(tag.id, strokes);
  }
  for (const [symbolId, strokes] of byDefSymbol) {
    const pageMaxX: number = strokes[0].maxX ?? PointUtils.getRealMaxX(pageSize);
    const pageMaxY: number = strokes[0].maxY ?? PointUtils.getRealMaxY(pageSize);
    const serialized = await Promise.all(strokes.map(el => serializeStroke(el)));
    const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
    const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
    if (!emrBbox) continue;

    const screenRect = emrBboxToScreenRect(emrBbox, pageSize, pageMaxX, pageMaxY, 300);
    cacheDefRect(page, {
      symbolId,
      screenLeft: screenRect.left, screenTop: screenRect.top,
      screenRight: screenRect.right, screenBottom: screenRect.bottom,
    });
  }

  console.log(`${LOG} refRectCache: loaded page=${page} entries=${_cache.get(page)?.length ?? 0} orphanEntries=${_orphanCache.get(page)?.length ?? 0} defEntries=${_defCache.get(page)?.length ?? 0}`);
}
