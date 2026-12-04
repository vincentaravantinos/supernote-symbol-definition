import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {SymbolTable} from '../model/types';
import {buildRefTag, buildRefPadTag, makeRefId} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR, buildRefPaddingDotEl, emrBboxToScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {getOrCreateTable, addRef} from './symbolTable';
import {resolveSymbolElementsOnPage, resolveRefInstanceOnPage} from './resolve';
import {openPicker, showBusy} from './pickerBridge';
import {cacheRefRect} from './refRectCache';
import {buildStrokeLinkEl} from '../utils/strokeLink';
import {forgetUsages} from './resultLists';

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

  const serialized = await Promise.all(defTagged.map(te => serializeStroke(te.el)));
  const defStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (defStrokes.length === 0) return 'Failed to read term stroke data.';

  // 4. Get current page dimensions for EMR placement.
  const pageSize = await getPageSizeOrDefault(filePath, currentPage);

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

  // CR-041/CR-042: widen the reference's underline a little — see
  // buildRefPaddingDotEl (elementSerializer.ts) for why and how. Tagged
  // TD_REFPAD, not TD_REF (B-072) — resolveRefInstanceOnPage below still
  // picks it up for controlTrailNums, but it's excluded from anything that
  // treats "this reference's own ink" as the term's own identity (recovery).
  if (bbox) {
    const dotEl = await buildRefPaddingDotEl(bbox, pageMaxX, pageMaxY, pageSize, defStrokes[0], currentPage, buildRefPadTag(sym.id, refId), emrDelta);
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
      // Not gated on .success — unreliable for stroke links specifically
      // (SDK_DOC.md). Logged unconditionally for a diagnostic trail
      // without false-positive "failed" claims.
      const linkInsRes: any = await PluginFileAPI.insertElements(filePath, currentPage, [linkEl]);
      console.log(`${LOG} useSymbolAction: link insertElements settled`, linkInsRes);
    }
  } else {
    console.warn(`${LOG} useSymbolAction: could not find inserted strokes — link skipped`);
  }

  await addRef(filePath, sym.id, {page: currentPage, refId});
  forgetUsages(filePath, sym.id); // CR-001: next Find Usages rescans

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

  // [B-027] correlates with the parked native-crash investigation — the
  // one recorded crash happened ~6s after this exact line.
  console.log(`${LOG} useSymbolAction: [B-027] inserted ref=${refId} sym=${sym.id} page=${currentPage}`);
  return null;
}
