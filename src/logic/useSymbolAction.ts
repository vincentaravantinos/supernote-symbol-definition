import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {PageSize, SymbolTable} from '../model/types';
import {buildRefTag, makeRefId} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR} from '../utils/elementSerializer';
import {getOrCreateTable, addRef} from './symbolTable';
import {resolveSymbolElementsOnPage, resolveRefInstanceOnPage} from './resolve';
import {openPicker, showBusy} from './pickerBridge';
import {cacheRefRect, emrBboxToScreenRect} from './refRectCache';
import {buildStrokeLinkEl} from '../utils/strokeLink';

export async function useSymbolAction(
  filePath: string,
  currentPage: number,
  preloadedTable?: SymbolTable,
): Promise<string | null> {
  // 1. Load table and offer picker. CR-007: use the caller's already-loaded
  // table (e.g. from ensureHealthy) instead of re-reading it here.
  const table = preloadedTable ?? await getOrCreateTable(filePath);
  if (table.symbols.length === 0) return 'No terms defined yet.';

  const selectedId = await openPicker(table.symbols);
  if (!selectedId) return null; // cancelled

  // Switch UI back to busy while we do the insertion.
  showBusy();

  const sym = table.symbols.find(s => s.id === selectedId);
  if (!sym) return 'Term not found.';

  // 2. Read definition strokes fresh from the def page.
  const defTagged = await resolveSymbolElementsOnPage(
    filePath, sym.defPage, sym.id, ['def', 'defm'],
  );
  if (defTagged.length === 0) {
    return `Term not found on page ${sym.defPage + 1} — it may have been deleted.`;
  }

  // 3. Serialize definition strokes.
  const serialized = await Promise.all(defTagged.map(te => serializeStroke(te.el)));
  const defStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (defStrokes.length === 0) return 'Failed to read term stroke data.';

  // 4. Get current page dimensions for EMR placement.
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, currentPage);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  // 5. Compute EMR delta to center the strokes' own bbox on the page
  // (CR-013/REQ-021) — shifts the bbox's own center, not its corner, to
  // (pageMaxX/2, pageMaxY/2). Purely in EMR terms, no screen-px conversion
  // involved, so this isn't exposed to the emrPoint2Android scaling pitfall.
  const bbox = strokesBoundingBoxEMR(defStrokes, pageSize);
  const emrDelta = bbox
    ? {
        x: Math.round(pageMaxX / 2 - (bbox.minX + bbox.maxX) / 2),
        y: Math.round(pageMaxY / 2 - (bbox.minY + bbox.maxY) / 2),
      }
    : {x: 0, y: 0};

  // 6. Save before mutating.
  await PluginNoteAPI.saveCurrentNote();

  // 7. Build reference stroke elements tagged TD_REF:<id>:<refId>.
  const refId = makeRefId();
  const refTag = buildRefTag(sym.id, refId);
  const refEls: any[] = [];
  for (const stroke of defStrokes) {
    const el = await buildStroke(stroke, currentPage, refTag, emrDelta, pageSize);
    if (el) refEls.push(el);
  }
  if (refEls.length === 0) return 'Failed to build reference strokes.';

  // CR-041: widen the reference's underline a little — the SDK recomputes
  // a stroke Link's rendered geometry from controlTrailNums's own covered
  // strokes and ignores any rect/width passed directly (SDK_DOC.md), so
  // the only way to widen it is to make the covered strokes' own bounding
  // box bigger. Do that with an extra, near-invisible dot stroke placed
  // just past the ink's own corner and tagged the same as the reference
  // (TD_REF) so it's automatically included in controlTrailNums below,
  // and automatically travels with the reference on every rebuild path
  // that resolves "this reference's own ink" by tag (redefine, recovery,
  // disambiguation) — no separate wiring needed there.
  //
  // Must NOT be pure white (0xFF): confirmed on-device the SDK silently
  // drops a white stroke from the insert batch — insertElements still
  // reports success, but it's simply absent on the next read. Only
  // 0xFF (dropped) and black (visible, worked) are actually confirmed
  // so far — 0xFE (lightest non-white) is untested; if it also gets
  // dropped, back off toward a lighter-but-not-extreme grey and retest.
  //
  // Position derived from SDK_DOC.md's screen<->EMR formulas: the EMR
  // X/Y axes are swapped relative to screen X/Y, not just scaled
  // (screen.x depends on emrY inversely; screen.y depends on emrX
  // directly) — dialed in on-device against that mapping.
  if (bbox) {
    const pxToEmrX = pageMaxX / (pageSize.height - 1); // screen-vertical shift -> emrX
    const pxToEmrY = pageMaxY / (pageSize.width - 1);  // screen-horizontal shift -> emrY
    const padOffset = Math.round((bbox.maxY - bbox.minY) * 0.6) || 400;
    const upPx = 35;
    const leftPx = 42;
    const dotX = bbox.maxX - upPx * pxToEmrX;
    const dotY = (bbox.minY - padOffset) + leftPx * pxToEmrY;
    const dotSpan = Math.round(2 * pxToEmrY); // ~2 screen px — a dot, not a line
    const dotStroke = {
      thickness: defStrokes[0].thickness,
      layerNum: defStrokes[0].layerNum,
      penColor: 0xFE, // lightest non-white value — confirmed 0xFF (pure white) gets silently dropped
      penType: defStrokes[0].penType,
      // bbox is already rescaled to *this page's* EMR space (see
      // strokesBoundingBoxEMR) — srcMaxX/Y here must be the page's own
      // max, not defStrokes[0]'s original source max, or buildStroke's
      // own rescale double-applies the pageMaxX/srcMaxX factor.
      srcMaxX: pageMaxX,
      srcMaxY: pageMaxY,
      points: [{x: dotX, y: dotY}, {x: dotX + dotSpan, y: dotY + dotSpan}],
      pressures: [1, 1],
    };
    const dotEl = await buildStroke(dotStroke, currentPage, refTag, emrDelta, pageSize);
    if (dotEl) refEls.push(dotEl);
  }

  // 8. Insert reference strokes (crash-safe: strokes before link).
  const insRes: any = await PluginFileAPI.insertElements(filePath, currentPage, refEls);
  if (!insRes?.success) {
    console.error(`${LOG} useSymbolAction: insertElements(strokes) failed`, insRes);
    return 'Failed to insert reference strokes.';
  }

  // 9. Reload so the cache reflects the new strokes, then find their numInPage.
  await PluginCommAPI.reloadFile();
  const inserted = await resolveRefInstanceOnPage(filePath, currentPage, sym.id, refId);
  const controlNums = inserted.map(te => te.numInPage);

  // 10. Insert stroke link (underline + tap-to-jump to def page).
  if (controlNums.length > 0) {
    const linkEl = await buildStrokeLinkEl(filePath, currentPage, sym.defPage, controlNums, sym.id, refId);
    if (linkEl) {
      await PluginFileAPI.insertElements(filePath, currentPage, [linkEl]);
    }
  } else {
    console.warn(`${LOG} useSymbolAction: could not find inserted strokes — link skipped`);
  }

  // 11. Record reference in symbol table.
  await addRef(filePath, sym.id, {page: currentPage, refId});

  // 12. Final reload so link + strokes all render.
  await PluginCommAPI.reloadFile();

  // 13. Warm the ref-rect cache for the primary go-to-def path (finger tap).
  if (bbox) {
    const refEmrBbox = {
      minX: bbox.minX + emrDelta.x, minY: bbox.minY + emrDelta.y,
      maxX: bbox.maxX + emrDelta.x, maxY: bbox.maxY + emrDelta.y,
    };
    const screenRect = emrBboxToScreenRect(refEmrBbox, pageSize, pageMaxX, pageMaxY, 300);
    cacheRefRect(currentPage, {
      symbolId: sym.id, refId, defPage: sym.defPage, filePath,
      screenLeft: screenRect.left, screenTop: screenRect.top,
      screenRight: screenRect.right, screenBottom: screenRect.bottom,
    });
  }

  // [B-027] Tagged for correlation with the parked native-crash investigation
  // — the one recorded crash happened ~6s after this exact line. If it
  // recurs shortly after, that confirms this action's write tail (the two
  // reloadFile calls above) as the trigger rather than coincidence.
  console.log(`${LOG} useSymbolAction: [B-027] inserted ref=${refId} sym=${sym.id} page=${currentPage}`);
  return null;
}
