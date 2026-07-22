import {PluginCommAPI, PointUtils} from 'sn-plugin-lib';
import {
  ELEMENT_TYPES, TAG_DEFMARK, DEFMARK_GLYPH, DEFMARK_FONT_SIZE, DEFMARK_SIZE, DEFMARK_OFFSET_X,
  TAG_DEFLINE, DEFLINE_PEN_COLOR, DEFLINE_PEN_TYPE, DEFLINE_PEN_WIDTH, DEFLINE_PAD,
} from '../constants';
import {SerializedStroke, PageSize} from '../model/types';

async function drainAccessor<T>(accessor: any): Promise<T[]> {
  if (!accessor || typeof accessor.size !== 'function') return [];
  const n: number = await accessor.size();
  if (!n || n <= 0) return [];
  return await accessor.getRange(0, n);
}

// Read a stroke element into a plain data object.
export async function serializeStroke(el: any): Promise<SerializedStroke | null> {
  if (el?.type !== ELEMENT_TYPES.STROKE || !el.stroke) return null;
  const points = await drainAccessor<{x: number; y: number}>(el.stroke.points);
  const pressures = await drainAccessor<number>(el.stroke.pressures);
  return {
    thickness: el.thickness ?? 1,
    layerNum: el.layerNum ?? 0,
    penColor: el.stroke.penColor ?? 0,
    penType: el.stroke.penType ?? 10,
    srcMaxX: typeof el.maxX === 'number' && el.maxX > 0 ? el.maxX : 0,
    srcMaxY: typeof el.maxY === 'number' && el.maxY > 0 ? el.maxY : 0,
    points: points.map(p => ({x: p.x, y: p.y})),
    pressures: pressures.slice(),
  };
}

// Create a new stroke element from serialized data, rescaling points from the
// source EMR space (srcMaxX/Y) to the page's native EMR space (pageMaxX/Y).
// emrDelta translates the stroke to a new position in page-EMR units.
// extraScale additionally shrinks/grows the stroke around its own origin
// (applied on top of the source→page rescaling) — used to fit a small
// preview copy into a fixed-size box; omit for a normal, full-size copy.
export async function buildStroke(
  data: SerializedStroke,
  page: number,
  userData: string,
  emrDelta: {x: number; y: number},
  pageSize: PageSize,
  thicknessOverride?: number,
  extraScale: number = 1,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.STROKE);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;

  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
  const sx = (data.srcMaxX > 0 ? pageMaxX / data.srcMaxX : 1) * extraScale;
  const sy = (data.srcMaxY > 0 ? pageMaxY / data.srcMaxY : 1) * extraScale;

  el.thickness = thicknessOverride ?? data.thickness;
  el.pageNum = page;
  el.layerNum = data.layerNum;
  el.userData = userData;
  if (!el.stroke) el.stroke = {};
  el.stroke.penColor = data.penColor;
  el.stroke.penType = data.penType;

  const scaled = data.points.map(p => ({
    x: Math.round(p.x * sx + emrDelta.x),
    y: Math.round(p.y * sy + emrDelta.y),
  }));
  if (scaled.length > 0) {
    await el.stroke.points.setRange(0, scaled.length, scaled);
  }
  if (data.pressures.length > 0) {
    await el.stroke.pressures.setRange(0, data.pressures.length, data.pressures);
  }
  return el;
}

// Create a ≝ TEXT marker element at the vertical middle of screenRect's right edge.
export async function buildDefMarkEl(
  symbolId: string,
  screenRect: {left: number; top: number; right: number; bottom: number},
  page: number,
  pageSize: PageSize,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;

  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const left = Math.min(W - DEFMARK_SIZE, Math.max(0, screenRect.right - DEFMARK_SIZE / 2 + DEFMARK_OFFSET_X));
  const top  = Math.min(H - DEFMARK_SIZE, Math.max(0, Math.round((screenRect.top + screenRect.bottom) / 2 - DEFMARK_SIZE / 2)));

  el.textBox = {
    fontSize:           DEFMARK_FONT_SIZE,
    textContentFull:    DEFMARK_GLYPH,
    textRect:           {left, top, right: left + DEFMARK_SIZE, bottom: top + DEFMARK_SIZE},
    textAlign:          0,
    textBold:           0,
    textItalics:        0,
    textFrameWidthType: 0,
    textFrameStyle:     0,
    textEditable:       0,
  };
  el.userData = TAG_DEFMARK + symbolId;
  el.pageNum  = page;
  return el;
}

// Create a purely-visual underline (GEO_polygon line, no navigation) below
// a definition's bounding box (F-011) — tagged SD_DEFLINE:<id> so it can be
// found and replaced on redefine, the same way the ≝ marker already is.
export async function buildDefLineEl(
  symbolId: string,
  screenRect: {left: number; top: number; right: number; bottom: number},
  page: number,
  pageSize: PageSize,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.GEO);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;

  const H = pageSize.height - 1;
  const y = Math.min(H, screenRect.bottom + DEFLINE_PAD);

  el.pageNum  = page;
  el.userData = TAG_DEFLINE + symbolId;
  el.geometry = {
    type:   'GEO_polygon',
    penColor: DEFLINE_PEN_COLOR,
    penType:  DEFLINE_PEN_TYPE,
    penWidth: DEFLINE_PEN_WIDTH,
    showLassoAfterInsert: false,
    points: [
      {x: screenRect.left,  y},
      {x: screenRect.right, y},
    ],
    ellipseCenterPoint: null,
    ellipseMajorAxisRadius: 0,
    ellipseMinorAxisRadius: 0,
    ellipseAngle: 0,
  };
  return el;
}

// Bounding box of serialized strokes in page-EMR space, after rescaling.
// Returns null if no points.
export function strokesBoundingBoxEMR(
  strokes: SerializedStroke[],
  pageSize: PageSize,
): {minX: number; minY: number; maxX: number; maxY: number} | null {
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes) {
    const sx = s.srcMaxX > 0 ? pageMaxX / s.srcMaxX : 1;
    const sy = s.srcMaxY > 0 ? pageMaxY / s.srcMaxY : 1;
    for (const p of s.points) {
      const rx = p.x * sx, ry = p.y * sy;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
  }
  if (minX === Infinity) return null;
  return {minX, minY, maxX, maxY};
}
