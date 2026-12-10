import {PluginCommAPI, PluginFileAPI, PluginManager, PointUtils} from 'sn-plugin-lib';
import {
  LOG, ELEMENT_TYPES, TAG_DEFMARK, DEFMARK_GLYPH, DEFMARK_FONT_SIZE, DEFMARK_SIZE, DEFMARK_OFFSET_X,
  TAG_DEFLINE, DEFLINE_PEN_COLOR, DEFLINE_PEN_TYPE, DEFLINE_PEN_WIDTH, DEFLINE_PAD, PREVIEW_LASSO_PAD,
} from '../constants';
import {SerializedStroke, PageSize} from '../model/types';

// Shared across every logic/*.ts file that needs a page's dimensions —
// falls back to a standard Supernote page size if the read fails, rather
// than making every call site repeat the same fallback literal.
export async function getPageSizeOrDefault(filePath: string, page: number): Promise<PageSize> {
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  return sizeRes?.success && sizeRes.result
    ? {width: sizeRes.result.width, height: sizeRes.result.height}
    : {width: 1404, height: 1872};
}

// Captures a preview PNG from whatever lasso selection is currently
// active — the caller is responsible for that being the right one.
// Shared by defineAction (captures directly from the user's own open
// lasso) and captureLassoPreview below. Never throws — a missing preview
// is never fatal to the action capturing it, just logged.
export async function capturePreviewPng(callerLabel: string, symbolId: string): Promise<string | undefined> {
  try {
    const pluginDir = await PluginManager.getPluginDirPath();
    if (!pluginDir) throw new Error('no plugin dir');
    const previewFile = `${pluginDir}/preview_${symbolId}.png`;
    const prevRes: any = await PluginCommAPI.generateLassoPreview(previewFile);
    if (prevRes?.success && prevRes.result?.imagePath) return prevRes.result.imagePath;
    console.warn(`${LOG} ${callerLabel}: generateLassoPreview failed`, prevRes);
  } catch (e) {
    console.warn(`${LOG} ${callerLabel}: preview capture threw`, e);
  }
  return undefined;
}

// Lassos a term's ink strokes (on the shown page), captures a preview
// from them, then optionally dismisses that lasso — reached through
// captureTermPreview (logic/termPreview.ts), and directly by a redefine
// from another page. B-090: the image is exactly the selection — or, if
// nothing got selected, whatever lasso was already active — so capture
// only when the selection is exactly these strokes; otherwise no preview
// beats a wrong one.
export async function captureLassoPreview(
  inkEls: any[],
  pageSize: PageSize,
  symbolId: string,
  callerLabel: string,
  dismissAfter: boolean,
): Promise<string | undefined> {
  try {
    const strokes = (await Promise.all(inkEls.map(serializeStroke))).filter((s): s is SerializedStroke => s !== null);
    const inkBbox = strokesBoundingBoxEMR(strokes, pageSize);
    if (!inkBbox) return undefined;
    const inkNums: number[] = inkEls.map(el => el.numInPage);
    const rect = emrBboxToScreenRect(inkBbox, pageSize, PREVIEW_LASSO_PAD);
    const lassoRes: any = await PluginCommAPI.lassoElements(rect);
    let path: string | undefined;
    if (lassoRes?.success && lassoRes.result !== false) {
      const selRes: any = await PluginCommAPI.getLassoElements();
      const selected: number[] = (selRes?.success ? selRes.result ?? [] : []).map((e: any) => e.numInPage);
      const want = new Set(inkNums);
      if (selected.length === want.size && selected.every(n => want.has(n))) {
        path = await capturePreviewPng(callerLabel, symbolId);
      } else {
        console.warn(`${LOG} ${callerLabel}: preview lasso selected [${selected}], term ink is [${inkNums}] — no preview`);
      }
    } else {
      console.warn(`${LOG} ${callerLabel}: preview lasso selected nothing — no preview`, lassoRes);
    }
    if (dismissAfter) await PluginCommAPI.setLassoBoxState(2);
    return path;
  } catch (e) {
    console.warn(`${LOG} ${callerLabel}: preview capture threw`, e);
    return undefined;
  }
}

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
// a definition's bounding box (F-011) — tagged TD_DEFLINE:<id> so it can be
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

// Convert an EMR bounding box to a screen-px rect (SDK_DOC.md §3, Coordinates):
//   screen.x = (W-1) - emrY * (W-1) / pageMaxY
//   screen.y =  emrX * (H-1) / pageMaxX
// EMR x-axis maps to screen y-axis; EMR y-axis maps to screen x-axis (swapped).
//
// B-077: the page scale is derived here, never passed in — the bbox is
// always page-scale (strokesBoundingBoxEMR already converted each stroke),
// and passing a stroke's own maxX/maxY scaled foreign strokes twice.
export function emrBboxToScreenRect(
  bbox: {minX: number; minY: number; maxX: number; maxY: number},
  pageSize: PageSize,
  padding = 0,
): {left: number; top: number; right: number; bottom: number} {
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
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

// CR-041/CR-042: builds a near-invisible padding-dot stroke that widens a
// reference's underline — the SDK recomputes a stroke Link's rendered
// geometry from controlTrailNums's own covered strokes and ignores any
// rect/width passed directly (SDK_DOC.md), so the only way to widen it is
// to make the covered strokes' own bounding box bigger. Shared by fresh
// reference insertion (useSymbolAction.ts) and the redefine rebuild path
// (renameAction.ts, CR-042) so both stay in sync — this used to be
// duplicated inline and only one of the two copies ever got written.
//
// `bbox` is the strokes' own bounding box *before* `emrDelta` is applied
// (same convention as the strokes it's padding); `styleStroke` supplies
// thickness/layerNum/penType to match, typically the first of those
// strokes.
//
// Must NOT be pure white (0xFF): confirmed on-device the SDK silently
// drops a white stroke from the insert batch — insertElements still
// reports success, but it's simply absent on the next read. 0xFE
// (lightest non-white) confirmed to both survive and be imperceptible.
//
// Position derived from SDK_DOC.md's screen<->EMR formulas: the EMR
// X/Y axes are swapped relative to screen X/Y, not just scaled
// (screen.x depends on emrY inversely; screen.y depends on emrX
// directly) — dialed in on-device against that mapping.
export async function buildRefPaddingDotEl(
  bbox: {minX: number; minY: number; maxX: number; maxY: number},
  pageMaxX: number,
  pageMaxY: number,
  pageSize: PageSize,
  styleStroke: {thickness: number; layerNum: number; penType: number},
  page: number,
  tag: string,
  emrDelta: {x: number; y: number},
): Promise<any | null> {
  const pxToEmrX = pageMaxX / (pageSize.height - 1); // screen-vertical shift -> emrX
  const pxToEmrY = pageMaxY / (pageSize.width - 1);  // screen-horizontal shift -> emrY
  // B-073: fixed offset, not scaled by the symbol's own width — scaling
  // made this shrink toward zero for narrow symbols, leaving the dot too
  // close to the ink to widen anything. Dialed in on-device (~106px at
  // this page's pxToEmrY) — see DECISIONS.md.
  const padOffset = 900;
  const upPx = 35;
  const leftPx = 42;
  const dotX = bbox.maxX - upPx * pxToEmrX;
  const dotY = (bbox.minY - padOffset) + leftPx * pxToEmrY;
  const dotSpan = Math.round(2 * pxToEmrY); // ~2 screen px — a dot, not a line
  const dotStroke: SerializedStroke = {
    thickness: styleStroke.thickness,
    layerNum: styleStroke.layerNum,
    penColor: 0xFE, // lightest non-white value — confirmed 0xFF (pure white) gets silently dropped
    penType: styleStroke.penType,
    // bbox is already rescaled to *this page's* EMR space (see
    // strokesBoundingBoxEMR) — srcMaxX/Y here must be the page's own
    // max, not the original source max, or buildStroke's own rescale
    // double-applies the pageMaxX/srcMaxX factor.
    srcMaxX: pageMaxX,
    srcMaxY: pageMaxY,
    points: [{x: dotX, y: dotY}, {x: dotX + dotSpan, y: dotY + dotSpan}],
    pressures: [1, 1],
  };
  return buildStroke(dotStroke, page, tag, emrDelta, pageSize);
}
