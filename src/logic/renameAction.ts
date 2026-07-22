import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PluginManager, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {PageSize, SerializedStroke} from '../model/types';
import {buildDefTag, buildDefmTag, buildRefTag} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl} from '../utils/elementSerializer';
import {getOrCreateTable, upsertSymbol} from './symbolTable';
import {resolveSymbolElementsOnPage, resolveRefInstanceOnPage, resolveRefLinkOnPage, sweepHLOnPage} from './resolve';
import {buildStrokeLinkEl} from '../utils/strokeLink';
import {cacheRefRect, emrBboxToScreenRect, invalidatePage} from './refRectCache';

// Phase 2 of the two-phase rename flow.
//   filePath     : current note
//   currentPage  : the page where the user drew and lassoed the new ink
//   symbolId     : the symbol chosen in phase 1
//   newElements  : untagged stroke elements from the phase-2 lasso
//
// The new ink is repositioned onto the def page at the old definition's location.
// All existing references are redrawn with the new shape at their current positions.
export async function renameAction(
  filePath: string,
  currentPage: number,
  symbolId: string,
  newElements: any[],
): Promise<string | null> {
  // 1. Look up the symbol.
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Symbol not found — it may have been deleted.';
  const defPage = sym.defPage;

  // 2. Get def page size.
  const defSizeRes: any = await PluginFileAPI.getPageSize(filePath, defPage);
  const defPageSize: PageSize =
    defSizeRes?.success && defSizeRes.result
      ? {width: defSizeRes.result.width, height: defSizeRes.result.height}
      : {width: 1404, height: 1872};

  // 3. Serialize new strokes before any mutations.
  const serialized = await Promise.all(newElements.map(el => serializeStroke(el)));
  const validNew = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validNew.length === 0) return 'Failed to read new stroke data.';

  // 4. Resolve old def strokes and old marker from the def page (single getElements call).
  // oldDefTagged can legitimately be empty: the user may have erased the old
  // definition ink by hand before writing the new ink in its place (the
  // erase-first redefine workflow). Only bail if the marker is gone too —
  // that means the symbol has no trace left on the page at all.
  const allOldTagged = await resolveSymbolElementsOnPage(filePath, defPage, symbolId, ['def', 'defm', 'defmark', 'defline']);
  const oldDefTagged  = allOldTagged.filter(t => t.tag.kind === 'def' || t.tag.kind === 'defm');
  const oldMarkTagged = allOldTagged.filter(t => t.tag.kind === 'defmark');
  const oldLineTagged = allOldTagged.filter(t => t.tag.kind === 'defline');
  if (oldDefTagged.length === 0 && oldMarkTagged.length === 0) {
    return `Definition not found on page ${defPage + 1} — it may have been deleted.`;
  }
  const oldDefSerialized = (
    await Promise.all(oldDefTagged.map(te => serializeStroke(te.el)))
  ).filter((s): s is NonNullable<typeof s> => s !== null);

  // 5. Compute bboxes in def page EMR space and derive placement delta.
  const oldDefBbox = strokesBoundingBoxEMR(oldDefSerialized, defPageSize);
  const newBboxOnDef = strokesBoundingBoxEMR(validNew, defPageSize);
  const emrDelta =
    newBboxOnDef && oldDefBbox
      ? {x: oldDefBbox.minX - newBboxOnDef.minX, y: oldDefBbox.minY - newBboxOnDef.minY}
      : {x: 0, y: 0};

  const pageMaxX = PointUtils.getRealMaxX(defPageSize);
  const pageMaxY = PointUtils.getRealMaxY(defPageSize);

  // 6. Capture a clean preview: the user's own lasso also contains the ≝
  // marker (required for redefine detection), so lasso just the new ink's
  // own bounding box instead, capture from that, then close it (B-025).
  let previewPath: string | undefined;
  if (newBboxOnDef) {
    try {
      const previewRect = emrBboxToScreenRect(newBboxOnDef, defPageSize, pageMaxX, pageMaxY, 0);
      const lassoRes: any = await PluginCommAPI.lassoElements(previewRect);
      if (lassoRes?.success) {
        const pluginDir = await PluginManager.getPluginDirPath();
        if (!pluginDir) throw new Error('no plugin dir');
        const previewFile = `${pluginDir}/preview_${symbolId}.png`;
        const prevRes: any = await PluginCommAPI.generateLassoPreview(previewFile);
        if (prevRes?.success && prevRes.result?.imagePath) previewPath = prevRes.result.imagePath;
        await PluginCommAPI.setLassoBoxState(2);
      }
    } catch (e) {
      console.warn(`${LOG} renameAction: preview capture threw`, e);
    }
  }

  // 7. Sweep stale highlights on def page, dismiss lasso, save.
  await sweepHLOnPage(filePath, defPage);
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  // 8. Build new tagged def strokes at natural thickness, positioned at the old def location.
  const newDefEls: any[] = [];
  for (let i = 0; i < validNew.length; i++) {
    const userData = i === 0 ? buildDefTag(symbolId) : buildDefmTag(symbolId);
    const el = await buildStroke(validNew[i], defPage, userData, emrDelta, defPageSize);
    if (el) newDefEls.push(el);
  }
  if (newDefEls.length === 0) return 'Failed to build new definition strokes.';

  // 8b. Build new ≜ marker and batch it into the same insertElements call.
  const newPlacedBbox = newBboxOnDef ? {
    minX: newBboxOnDef.minX + emrDelta.x, minY: newBboxOnDef.minY + emrDelta.y,
    maxX: newBboxOnDef.maxX + emrDelta.x, maxY: newBboxOnDef.maxY + emrDelta.y,
  } : null;
  const newScreenRect = newPlacedBbox
    ? emrBboxToScreenRect(newPlacedBbox, defPageSize, pageMaxX, pageMaxY, 0)
    : null;
  const newMarkEl = newScreenRect
    ? await buildDefMarkEl(symbolId, newScreenRect, defPage, defPageSize)
    : null;
  if (newMarkEl) newDefEls.push(newMarkEl);

  // 8c. Build new definition underline (F-011) and batch it in too.
  const newLineEl = newScreenRect
    ? await buildDefLineEl(symbolId, newScreenRect, defPage, defPageSize)
    : null;
  if (newLineEl) newDefEls.push(newLineEl);

  // 9. Insert new def strokes (crash-safe: before delete).
  const insRes: any = await PluginFileAPI.insertElements(filePath, defPage, newDefEls);
  if (!insRes?.success) {
    console.error(`${LOG} renameAction: insertElements(def) failed`, insRes);
    return 'Failed to insert new definition strokes.';
  }

  // 10. Delete old def strokes, old marker, old underline, and the raw new strokes.
  const oldDefNums  = oldDefTagged.map(te => te.numInPage);
  const oldMarkNums = oldMarkTagged.map(t => t.numInPage);
  const oldLineNums = oldLineTagged.map(t => t.numInPage);
  const newRawNums  = newElements.map((el: any) => el.numInPage as number);
  if (currentPage === defPage) {
    await PluginFileAPI.deleteElements(filePath, defPage, [...oldDefNums, ...oldMarkNums, ...oldLineNums, ...newRawNums]);
  } else {
    await Promise.all([
      PluginFileAPI.deleteElements(filePath, defPage, [...oldDefNums, ...oldMarkNums, ...oldLineNums]),
      PluginFileAPI.deleteElements(filePath, currentPage, newRawNums),
    ]);
  }

  // 11. Update all references.
  for (const ref of sym.refs) {
    await updateRef(filePath, ref.page, currentPage, defPage, symbolId, ref.refId, validNew);
  }

  // 12. Persist updated symbol record.
  await upsertSymbol(filePath, {...sym, previewPath});

  // 13. Final reload.
  await PluginCommAPI.reloadFile();

  // [B-027] Tagged for correlation with the parked native-crash investigation
  // — if a crash recurs shortly after this line, it narrows the trigger to
  // this action's write tail (last reloadFile a few lines above).
  console.log(`${LOG} renameAction: [B-027] id=${symbolId} defPage=${defPage} refs=${sym.refs.length}`);
  return null;
}

// Replace one reference instance's strokes with the new ink at the old ref's position.
async function updateRef(
  filePath: string,
  refPage: number,
  currentPage: number,
  defPage: number,
  symbolId: string,
  refId: string,
  newDefStrokes: SerializedStroke[],
): Promise<void> {
  // A. Get ref page size.
  const refSizeRes: any = await PluginFileAPI.getPageSize(filePath, refPage);
  const refPageSize: PageSize =
    refSizeRes?.success && refSizeRes.result
      ? {width: refSizeRes.result.width, height: refSizeRes.result.height}
      : {width: 1404, height: 1872};
  const refMaxX = PointUtils.getRealMaxX(refPageSize);
  const refMaxY = PointUtils.getRealMaxY(refPageSize);

  // B. Resolve existing ref strokes and the old stroke-link (if any), before
  // anything is mutated — the link has no tag connecting it to specific
  // strokes other than SD_REFLINK itself, so it must be found now (B-024).
  const oldTagged = await resolveRefInstanceOnPage(filePath, refPage, symbolId, refId);
  if (oldTagged.length === 0) {
    console.warn(`${LOG} updateRef: no strokes for refId=${refId} page=${refPage} — skipping`);
    return;
  }
  const oldLinkTagged = await resolveRefLinkOnPage(filePath, refPage, symbolId, refId);

  // C. Get old ref bbox for placement.
  const oldSerialized = (
    await Promise.all(oldTagged.map(te => serializeStroke(te.el)))
  ).filter((s): s is NonNullable<typeof s> => s !== null);
  const oldRefBbox = strokesBoundingBoxEMR(oldSerialized, refPageSize);

  // D. Compute new bbox using ref page dimensions (matches buildStroke scaling).
  const newBboxOnRef = strokesBoundingBoxEMR(newDefStrokes, refPageSize);
  const emrDelta =
    newBboxOnRef && oldRefBbox
      ? {x: oldRefBbox.minX - newBboxOnRef.minX, y: oldRefBbox.minY - newBboxOnRef.minY}
      : {x: 0, y: 0};

  // E. Build new ref strokes.
  const refTag = buildRefTag(symbolId, refId);
  const newRefEls: any[] = [];
  for (const stroke of newDefStrokes) {
    const el = await buildStroke(stroke, refPage, refTag, emrDelta, refPageSize);
    if (el) newRefEls.push(el);
  }
  if (newRefEls.length === 0) {
    console.warn(`${LOG} updateRef: failed to build strokes refId=${refId}`);
    return;
  }

  // F. Insert (crash-safe) then delete the old strokes and old link together.
  const insRes: any = await PluginFileAPI.insertElements(filePath, refPage, newRefEls);
  if (!insRes?.success) {
    console.error(`${LOG} updateRef: insertElements failed refId=${refId}`, insRes);
    return;
  }
  const oldNums = [...oldTagged.map(te => te.numInPage), ...oldLinkTagged.map(te => te.numInPage)];
  await PluginFileAPI.deleteElements(filePath, refPage, oldNums);

  // G. Rebuild the stroke link for every reference, regardless of page
  // (B-024 — this used to be same-page only). reloadFile() is only needed
  // here for the same-page case's immediate visual refresh; reading back
  // the just-inserted strokes' numInPage below doesn't depend on it.
  if (refPage === currentPage) {
    await PluginCommAPI.reloadFile();
  }
  const inserted = await resolveRefInstanceOnPage(filePath, refPage, symbolId, refId);
  const controlNums = inserted.map(te => te.numInPage);
  if (controlNums.length > 0) {
    const linkEl = await buildStrokeLinkEl(filePath, refPage, defPage, controlNums, symbolId, refId);
    if (linkEl) await PluginFileAPI.insertElements(filePath, refPage, [linkEl]);
  } else {
    console.warn(`${LOG} updateRef: inserted strokes not found for link refId=${refId}`);
  }

  // H. Invalidate + re-warm refRectCache.
  invalidatePage(refPage);
  if (refPage === currentPage && newBboxOnRef && oldRefBbox) {
    const newEmrBbox = {
      minX: newBboxOnRef.minX + emrDelta.x, minY: newBboxOnRef.minY + emrDelta.y,
      maxX: newBboxOnRef.maxX + emrDelta.x, maxY: newBboxOnRef.maxY + emrDelta.y,
    };
    const sr = emrBboxToScreenRect(newEmrBbox, refPageSize, refMaxX, refMaxY, 300);
    cacheRefRect(refPage, {
      symbolId, refId, defPage, filePath,
      screenLeft: sr.left, screenTop: sr.top, screenRight: sr.right, screenBottom: sr.bottom,
    });
  }
}
