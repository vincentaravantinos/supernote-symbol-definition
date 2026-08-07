import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PluginManager, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {PageSize, SerializedStroke, SymbolTable, RefLocation} from '../model/types';
import {buildDefTag, buildDefmTag, buildRefTag, buildRefPadTag} from '../utils/tags';
import {parseTag} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl, buildRefPaddingDotEl} from '../utils/elementSerializer';
import {getOrCreateTable, upsertSymbol} from './symbolTable';
import {resolveSymbolElementsOnPage} from './resolve';
import {buildStrokeLinkEl} from '../utils/strokeLink';
import {cacheRefRect, emrBboxToScreenRect, invalidatePage} from './refRectCache';
import {updateBusyText} from './pickerBridge';

// Note: PluginFileAPI.getElements has reversed argument order vs. all other
// file APIs: getElements(page, notePath) — see SDK_DOC.
function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// Phase 2 of the two-phase rename flow.
//   filePath     : current note
//   currentPage  : the page where the user drew and lassoed the new ink
//   symbolId     : the symbol chosen in phase 1
//   newElements  : untagged stroke elements from the phase-2 lasso
//   preloadedTable : the caller's already-loaded table (CR-007), if any —
//   avoids a redundant re-read of data ensureHealthy just fetched/healed.
//
// The new ink is repositioned onto the def page at the old definition's location.
// All existing references are redrawn with the new shape at their current positions.
export async function renameAction(
  filePath: string,
  currentPage: number,
  symbolId: string,
  newElements: any[],
  preloadedTable?: SymbolTable,
): Promise<string | null> {
  // 1. Look up the symbol.
  const table = preloadedTable ?? await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Term not found — it may have been deleted.';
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
    return `Term not found on page ${defPage + 1} — it may have been deleted.`;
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
        // CR-007: dismissing here was redundant — step 7 below
        // unconditionally dismisses the lasso a few statements later,
        // with nothing in between that depends on it being closed yet.
      }
    } catch (e) {
      console.warn(`${LOG} renameAction: preview capture threw`, e);
    }
  }

  // 7. Dismiss lasso, save.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  // 8. Build new tagged def strokes at natural thickness, positioned at the old def location.
  const newDefEls: any[] = [];
  for (let i = 0; i < validNew.length; i++) {
    const userData = i === 0 ? buildDefTag(symbolId) : buildDefmTag(symbolId);
    const el = await buildStroke(validNew[i], defPage, userData, emrDelta, defPageSize);
    if (el) newDefEls.push(el);
  }
  if (newDefEls.length === 0) return 'Failed to build new term strokes.';

  // 8b. Build new ≝ marker and batch it into the same insertElements call.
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
    return 'Failed to insert new term strokes.';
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

  // B-054: the redefined def/marker ink must be visible to hitTestDef
  // immediately. The ref-page loop below (step 11) already invalidates
  // each refPage it touches, but defPage itself needs its own call —
  // it's only covered by that loop when a reference happens to share
  // defPage's page, which isn't guaranteed.
  invalidatePage(defPage);

  // 11. Update all references, grouped by page (CR-007 round 2) — refs
  // sharing a page get their insert/delete/link calls batched into one
  // round trip each instead of one per reference. Groups still run
  // sequentially relative to each other (no parallelism introduced).
  const refsByPage = new Map<number, RefLocation[]>();
  for (const ref of sym.refs) {
    const list = refsByPage.get(ref.page) ?? [];
    list.push(ref);
    refsByPage.set(ref.page, list);
  }
  // CR-017: this loop, not the scan that may precede it, is the genuinely
  // slow part of a redefine — each page does several native round trips
  // (insert/delete/reload/re-read/insert-link) per reference, plus one
  // createElement call per stroke per reference inside updateRefsOnPage
  // itself (buildStroke) — granular enough to report per-reference
  // progress, not just per-page.
  let pageGroupIdx = 0;
  const totalPageGroups = refsByPage.size;
  for (const [refPage, refs] of refsByPage) {
    pageGroupIdx++;
    await updateRefsOnPage(filePath, refPage, currentPage, defPage, symbolId, refs, validNew, pageGroupIdx, totalPageGroups);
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

// Replace every reference instance on one page with the new ink at each
// ref's own old position (CR-007 round 2: batches all refs sharing a page
// into one insert/delete/link-insert round trip each, instead of one set
// per reference — still fully sequential across different pages' groups).
async function updateRefsOnPage(
  filePath: string,
  refPage: number,
  currentPage: number,
  defPage: number,
  symbolId: string,
  refs: RefLocation[],
  newDefStrokes: SerializedStroke[],
  pageGroupIdx: number,
  totalPageGroups: number,
): Promise<void> {
  // A. Get ref page size (once for every ref on this page).
  const refSizeRes: any = await PluginFileAPI.getPageSize(filePath, refPage);
  const refPageSize: PageSize =
    refSizeRes?.success && refSizeRes.result
      ? {width: refSizeRes.result.width, height: refSizeRes.result.height}
      : {width: 1404, height: 1872};
  const refMaxX = PointUtils.getRealMaxX(refPageSize);
  const refMaxY = PointUtils.getRealMaxY(refPageSize);

  // B. One getElements for the whole page, reused to resolve every ref's
  // own old strokes + old stroke-link (B-024: the link has no tag
  // connecting it to specific strokes other than TD_REFLINK itself, so
  // it must be found now, before anything is mutated).
  const refPageRes: any = await getElements(filePath, refPage);
  const refPageEls: any[] = refPageRes?.success ? (refPageRes.result ?? []) : [];
  const parsed = refPageEls.map(el => ({el, numInPage: el.numInPage as number, tag: parseTag(el?.userData)}));

  const newBboxOnRef = strokesBoundingBoxEMR(newDefStrokes, refPageSize);
  const allNewRefEls: any[] = [];
  const allOldNums: number[] = [];
  interface PerRef { refId: string; emrDelta: {x: number; y: number}; oldRefBbox: ReturnType<typeof strokesBoundingBoxEMR> }
  const perRef: PerRef[] = [];

  let refIdx = 0;
  for (const ref of refs) {
    refIdx++;
    // CR-017: per-reference granularity, not just per-page — buildStroke
    // below makes one native createElement call per stroke per reference,
    // genuinely the finest-grained real work happening here.
    updateBusyText(`Updating reference ${refIdx} of ${refs.length} (page ${pageGroupIdx} of ${totalPageGroups} pages with references)…`);
    // B-072: broadened to 'refpad' too, or a stale padding dot from a
    // previous CR-041/CR-042 insert would survive every redefine untouched.
    const oldTagged = parsed.filter(te => (te.tag.kind === 'ref' || te.tag.kind === 'refpad') && te.tag.id === symbolId && te.tag.refId === ref.refId);
    if (oldTagged.length === 0) {
      console.warn(`${LOG} updateRefsOnPage: no strokes for refId=${ref.refId} page=${refPage} — skipping`);
      continue;
    }
    const oldLinkTagged = parsed.filter(te => te.tag.kind === 'reflink' && te.tag.id === symbolId && te.tag.refId === ref.refId);

    // C. Get old ref bbox for placement.
    const oldSerialized = (
      await Promise.all(oldTagged.map(te => serializeStroke(te.el)))
    ).filter((s): s is NonNullable<typeof s> => s !== null);
    const oldRefBbox = strokesBoundingBoxEMR(oldSerialized, refPageSize);

    // D. Compute this ref's own placement delta.
    const emrDelta =
      newBboxOnRef && oldRefBbox
        ? {x: oldRefBbox.minX - newBboxOnRef.minX, y: oldRefBbox.minY - newBboxOnRef.minY}
        : {x: 0, y: 0};

    // E. Build this ref's new strokes, collected into the shared batch.
    const refTag = buildRefTag(symbolId, ref.refId);
    let built = 0;
    for (const stroke of newDefStrokes) {
      const el = await buildStroke(stroke, refPage, refTag, emrDelta, refPageSize);
      if (el) { allNewRefEls.push(el); built++; }
    }
    if (built === 0) {
      console.warn(`${LOG} updateRefsOnPage: failed to build strokes refId=${ref.refId}`);
      continue;
    }
    // CR-042: same padding dot CR-041 gives freshly-inserted references —
    // without this, a reference reverts to the tighter, pre-CR-041
    // underline width on every redefine, since this rebuild always copies
    // fresh ink from the definition's own current strokes, which never
    // include a dot themselves.
    if (newBboxOnRef) {
      const dotEl = await buildRefPaddingDotEl(newBboxOnRef, refMaxX, refMaxY, refPageSize, newDefStrokes[0], refPage, buildRefPadTag(symbolId, ref.refId), emrDelta);
      if (dotEl) allNewRefEls.push(dotEl);
    }
    allOldNums.push(...oldTagged.map(te => te.numInPage), ...oldLinkTagged.map(te => te.numInPage));
    perRef.push({refId: ref.refId, emrDelta, oldRefBbox});
  }

  if (allNewRefEls.length === 0) return;

  // F. One batched insert (crash-safe: before delete), one batched delete,
  // for every ref on this page at once. (replaceElements was tried here
  // instead — see DECISIONS.md/SDK_DOC.md: it fails with the same error
  // 502 "Invalid element index for the link" as modifyElements does when
  // a stroke-link and strokes are batched together, confirmed on-device.)
  const insRes: any = await PluginFileAPI.insertElements(filePath, refPage, allNewRefEls);
  if (!insRes?.success) {
    console.error(`${LOG} updateRefsOnPage: insertElements failed page=${refPage}`, insRes);
    return;
  }
  await PluginFileAPI.deleteElements(filePath, refPage, allOldNums);

  // G. Rebuild the stroke link for every reference, regardless of page
  // (B-024 — this used to be same-page only). reloadFile() is only needed
  // here for the same-page case's immediate visual refresh; reading back
  // the just-inserted strokes' numInPage below doesn't depend on it.
  if (refPage === currentPage) {
    await PluginCommAPI.reloadFile();
  }
  const postRes: any = await getElements(filePath, refPage);
  const postEls: any[] = postRes?.success ? (postRes.result ?? []) : [];
  const postParsed = postEls.map(el => ({el, numInPage: el.numInPage as number, tag: parseTag(el?.userData)}));

  const allLinkEls: any[] = [];
  for (const info of perRef) {
    const controlNums = postParsed
      .filter(te => (te.tag.kind === 'ref' || te.tag.kind === 'refpad') && te.tag.id === symbolId && te.tag.refId === info.refId)
      .map(te => te.numInPage);
    if (controlNums.length > 0) {
      const linkEl = await buildStrokeLinkEl(filePath, refPage, defPage, controlNums, symbolId, info.refId);
      if (linkEl) allLinkEls.push(linkEl);
    } else {
      console.warn(`${LOG} updateRefsOnPage: inserted strokes not found for link refId=${info.refId}`);
    }
  }
  if (allLinkEls.length > 0) {
    await PluginFileAPI.insertElements(filePath, refPage, allLinkEls);
  }

  // H. Invalidate + re-warm refRectCache for every ref on this page.
  invalidatePage(refPage);
  if (refPage === currentPage && newBboxOnRef) {
    for (const info of perRef) {
      if (!info.oldRefBbox) continue;
      const newEmrBbox = {
        minX: newBboxOnRef.minX + info.emrDelta.x, minY: newBboxOnRef.minY + info.emrDelta.y,
        maxX: newBboxOnRef.maxX + info.emrDelta.x, maxY: newBboxOnRef.maxY + info.emrDelta.y,
      };
      const sr = emrBboxToScreenRect(newEmrBbox, refPageSize, refMaxX, refMaxY, 300);
      cacheRefRect(refPage, {
        symbolId, refId: info.refId, defPage, filePath,
        screenLeft: sr.left, screenTop: sr.top, screenRight: sr.right, screenBottom: sr.bottom,
      });
    }
  }
}
