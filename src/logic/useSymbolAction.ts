import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES, USE_INSERT_FRAC_X, USE_INSERT_FRAC_Y} from '../constants';
import {PageSize} from '../model/types';
import {buildRefTag} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR} from '../utils/elementSerializer';
import {getOrCreateTable, addRef} from './symbolTable';
import {resolveSymbolElementsOnPage, resolveRefInstanceOnPage, sweepHLOnPage} from './resolve';
import {openPicker, showBusy} from './pickerBridge';
import {cacheRefRect, emrBboxToScreenRect} from './refRectCache';

function makeRefId(): string {
  return 'ref_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

async function buildStrokeLinkEl(
  filePath: string,
  linkPage: number,
  defPage: number,
  controlNums: number[],
): Promise<any | null> {
  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.LINK);
  if (!cr?.success || !cr.result) return null;
  const el: any = cr.result;
  el.link = {
    category: 1,
    X: 1, Y: 1, width: 1, height: 1, // placeholder — SDK recomputes from controlTrailNums
    page: linkPage,
    style: 0,       // solid underline
    linkType: 0,    // note-page link
    destPath: filePath,
    destPage: defPage,
    fontSize: 0, fullText: '', showText: '', italic: 0,
    controlTrailNums: controlNums,
  };
  el.pageNum = linkPage;
  return el;
}

export async function useSymbolAction(
  filePath: string,
  currentPage: number,
): Promise<string | null> {
  // 1. Load table and offer picker.
  const table = await getOrCreateTable(filePath);
  if (table.symbols.length === 0) return 'No symbols defined yet.';

  const selectedId = await openPicker(table.symbols);
  if (!selectedId) return null; // cancelled

  // Switch UI back to busy while we do the insertion.
  showBusy();

  const sym = table.symbols.find(s => s.id === selectedId);
  if (!sym) return 'Symbol not found.';

  // 2. Read definition strokes fresh from the def page.
  const defTagged = await resolveSymbolElementsOnPage(
    filePath, sym.defPage, sym.id, ['def', 'defm'],
  );
  if (defTagged.length === 0) {
    return `Definition not found on page ${sym.defPage + 1} — it may have been deleted.`;
  }

  // 3. Serialize definition strokes.
  const serialized = await Promise.all(defTagged.map(te => serializeStroke(te.el)));
  const defStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (defStrokes.length === 0) return 'Failed to read definition stroke data.';

  // 4. Get current page dimensions for EMR placement.
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, currentPage);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  // 5. Compute EMR delta to place strokes at the fixed insert position.
  const bbox = strokesBoundingBoxEMR(defStrokes, pageSize);
  const emrDelta = bbox
    ? {
        x: Math.round(USE_INSERT_FRAC_X * pageMaxX - bbox.minX),
        y: Math.round(USE_INSERT_FRAC_Y * pageMaxY - bbox.minY),
      }
    : {x: 0, y: 0};

  // 6. Sweep stale highlights and save before mutating.
  await sweepHLOnPage(filePath, currentPage);
  await PluginNoteAPI.saveCurrentNote();

  // 7. Build reference stroke elements tagged SD_REF:<id>:<refId>.
  const refId = makeRefId();
  const refTag = buildRefTag(sym.id, refId);
  const refEls: any[] = [];
  for (const stroke of defStrokes) {
    const el = await buildStroke(stroke, currentPage, refTag, emrDelta, pageSize);
    if (el) refEls.push(el);
  }
  if (refEls.length === 0) return 'Failed to build reference strokes.';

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
    const linkEl = await buildStrokeLinkEl(filePath, currentPage, sym.defPage, controlNums);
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

  console.log(`${LOG} useSymbolAction: inserted ref=${refId} sym=${sym.id} page=${currentPage}`);
  return null;
}
