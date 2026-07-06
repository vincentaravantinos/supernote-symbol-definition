import {PluginFileAPI, PluginCommAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES, HL_PEN_COLOR, HL_PEN_TYPE, HL_PEN_WIDTH} from '../constants';
import {PageSize} from '../model/types';
import {buildHlTag} from '../utils/tags';
import {serializeStroke, strokesBoundingBoxEMR} from '../utils/elementSerializer';
import {resolveSymbolElementsOnPage, sweepHLOnPage} from './resolve';
import {emrBboxToScreenRect} from './refRectCache';

// ---- tight poll (no setTimeout) -------------------------------------------

async function pollForPage(targetPage: number, maxPolls = 300): Promise<void> {
  for (let i = 0; i < maxPolls; i++) {
    const res: any = await PluginCommAPI.getCurrentPageNum();
    if (res?.success && res.result === targetPage) return;
  }
  console.warn(`${LOG} pollForPage: gave up after ${maxPolls} polls (target=${targetPage})`);
}

// ---- highlight GEO builder --------------------------------------------------

async function buildHighlightGeo(
  filePath: string,
  defPage: number,
  symbolId: string,
): Promise<any | null> {
  // Get page size for coordinate conversion.
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, defPage);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  // Read definition strokes to get their bounding box.
  const defTagged = await resolveSymbolElementsOnPage(filePath, defPage, symbolId, ['def', 'defm']);
  if (defTagged.length === 0) {
    console.warn(`${LOG} buildHighlightGeo: no def strokes for ${symbolId} on page ${defPage}`);
    return null;
  }
  const serialized = await Promise.all(defTagged.map(te => serializeStroke(te.el)));
  const defStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(defStrokes, pageSize);
  if (!emrBbox) return null;

  // Convert EMR bbox to screen coords with generous padding.
  const PAD = 400; // EMR units
  const {left, top, right, bottom} = emrBboxToScreenRect(
    emrBbox, pageSize, pageMaxX, pageMaxY, PAD,
  );

  // Build GEO_polygon element (rectangle outline).
  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.GEO);
  if (!cr?.success || !cr.result) {
    console.error(`${LOG} buildHighlightGeo: createElement(GEO) failed`);
    return null;
  }
  const el: any = cr.result;
  el.pageNum  = defPage;
  el.userData = buildHlTag(defPage);
  el.geometry = {
    type:   'GEO_polygon',
    penColor: HL_PEN_COLOR,
    penType:  HL_PEN_TYPE,
    penWidth: HL_PEN_WIDTH,
    showLassoAfterInsert: false,
    points: [
      {x: left,  y: top},
      {x: right, y: top},
      {x: right, y: bottom},
      {x: left,  y: bottom},
      {x: left,  y: top},   // close the polygon
    ],
    ellipseCenterPoint: null,
    ellipseMajorAxisRadius: 0,
    ellipseMinorAxisRadius: 0,
    ellipseAngle: 0,
  };
  return el;
}

// ---- active HL tracking -----------------------------------------------------

// Page that currently has an active SD_HL frame (-1 = none).
// Cleared by sweepActiveHL on the next finger tap on that page.
let _activeHLPage = -1;

// Called from onMotionDown on every finger tap. No-op when no HL is active or
// the tap is on a different page; otherwise sweeps the frame and reloads.
export async function sweepActiveHL(filePath: string, page: number): Promise<void> {
  if (_activeHLPage !== page) return;
  _activeHLPage = -1;
  await sweepHLOnPage(filePath, page);
  await PluginCommAPI.reloadFile();
}

// ---- insert + poll ----------------------------------------------------------

// Navigate to defPage, wait for arrival, then insert a highlight GEO and
// reload so it is visible on first look.
export async function goToDefWithHighlight(
  filePath: string,
  defPage: number,
  symbolId: string,
): Promise<void> {
  console.log(`${LOG} goToDefWithHighlight: defPage=${defPage} sym=${symbolId}`);

  await pollForPage(defPage);
  await PluginCommAPI.reloadFile();
  await sweepHLOnPage(filePath, defPage);
  const geoEl = await buildHighlightGeo(filePath, defPage, symbolId);
  if (!geoEl) return;
  await PluginFileAPI.insertElements(filePath, defPage, [geoEl]);
  _activeHLPage = defPage;
  await PluginCommAPI.reloadFile();
  console.log(`${LOG} goToDefWithHighlight: done, HL visible on page=${defPage}`);
}
