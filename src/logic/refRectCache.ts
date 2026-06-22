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
const _loaded: Set<number> = new Set();

export function cacheRefRect(page: number, entry: RefCacheEntry): void {
  const entries = _cache.get(page) ?? [];
  // Replace existing entry with same refId, or append.
  const idx = entries.findIndex(e => e.refId === entry.refId);
  if (idx >= 0) entries[idx] = entry;
  else entries.push(entry);
  _cache.set(page, entries);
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

export function invalidatePage(page: number): void {
  _cache.delete(page);
  _loaded.delete(page);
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

  // Build a map from refId → all strokes belonging to that ref.
  const byRef: Map<string, {symbolId: string; strokes: any[]}> = new Map();
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind !== 'ref') continue;
    const {id: symbolId, refId} = tag;
    const bucket = byRef.get(refId) ?? {symbolId, strokes: []};
    bucket.strokes.push(el);
    byRef.set(refId, bucket);
  }

  if (byRef.size === 0) return;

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

  console.log(`${LOG} refRectCache: loaded page=${page} entries=${_cache.get(page)?.length ?? 0}`);
}
