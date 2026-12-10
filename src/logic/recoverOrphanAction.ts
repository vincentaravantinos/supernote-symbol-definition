import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {reloadNote} from './reload';
import {LOG} from '../constants';
import {OrphanRefLocation} from '../model/types';
import {buildDefTag, buildDefmTag, parseTag} from '../utils/tags';
import {
  serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl,
  emrBboxToScreenRect, getPageSizeOrDefault,
} from '../utils/elementSerializer';
import {upsertSymbol, findOrphanedReferences} from './symbolTable';
import {resolveSymbolElementsOnPage, getElements} from './resolve';
import {captureTermPreview} from './termPreview';
import {invalidatePage} from './refRectCache';
import {linkReferences} from './refLinks';
import {updateBusyText} from './pickerBridge';
import {forgetOrphanGroup} from './resultLists';

// CR-004: recover an orphaned symbol from one of its own still-orphaned
// references, instead of requiring the user to draw new ink. `sourceStrokes`
// are the lassoed reference's own STROKE elements (already resolved to real
// physical instances by the caller's own lasso — no tag-based re-resolution
// needed, sidesteps B-042's shared-refId ambiguity entirely for the source).
export async function recoverOrphanAction(
  filePath: string,
  page: number,
  symbolId: string,
  sourceStrokes: any[],
): Promise<string | null> {
  // 1. Fail fast, before mutating anything: confirm this symbol is still
  // genuinely orphaned and get its full, authoritative reference list.
  const {groups, inconclusive, defContentPagesById} = await findOrphanedReferences(filePath);
  if (inconclusive) {
    return 'Could not scan the note reliably right now — please try again.';
  }
  const group = groups.find(g => g.symbolId === symbolId);
  if (!group) {
    return 'No orphaned references found for this term — it may already have been resolved.';
  }

  const serialized = await Promise.all(sourceStrokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validStrokes.length === 0) return 'Failed to read reference stroke data.';

  // REQ-114 (B-061): this symbol's old definition content, if any, must not
  // carry over to the recreated symbol — wherever it physically is, not
  // just on this recovery page (the old definition could have lived on a
  // different page entirely, left behind with its content tag intact).
  // defContentPagesById comes from the same note-wide scan
  // findOrphanedReferences just did — no extra I/O for the lookup itself.
  // The recovery page's own content, if any, is read here — before any
  // mutation on this page, same ordering as assignDefinitionAction's own
  // old-content lookup. Other pages aren't touched by anything else in this
  // function, so they're read fresh later, right before being stripped.
  const staleContentLocations = defContentPagesById.get(symbolId) ?? [];
  const otherStaleContentPages = [...new Set(staleContentLocations.map(l => l.page))].filter(p => p !== page);
  const staleContentOnRecoveryPage = await resolveSymbolElementsOnPage(filePath, page, symbolId, ['defcontent']);

  // 3. Center placement, same math as useSymbolAction's fresh-reference
  // placement (REQ-098/CR-013).
  const pageSize = await getPageSizeOrDefault(filePath, page);
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  const bbox = strokesBoundingBoxEMR(validStrokes, pageSize);
  const emrDelta = bbox
    ? {
        x: Math.round(pageMaxX / 2 - (bbox.minX + bbox.maxX) / 2),
        y: Math.round(pageMaxY / 2 - (bbox.minY + bbox.maxY) / 2),
      }
    : {x: 0, y: 0};

  // 4. Save before mutating.
  await PluginNoteAPI.saveCurrentNote();

  // 5. Build tagged def strokes + marker + underline at the fixed position
  // (mirrors defineAction.ts's own construction).
  const newDefEls: any[] = [];
  for (let i = 0; i < validStrokes.length; i++) {
    const userData = i === 0 ? buildDefTag(symbolId) : buildDefmTag(symbolId);
    const el = await buildStroke(validStrokes[i], page, userData, emrDelta, pageSize);
    if (el) newDefEls.push(el);
  }
  if (newDefEls.length === 0) return 'Failed to build new term strokes.';

  const newPlacedBbox = bbox ? {
    minX: bbox.minX + emrDelta.x, minY: bbox.minY + emrDelta.y,
    maxX: bbox.maxX + emrDelta.x, maxY: bbox.maxY + emrDelta.y,
  } : null;
  const newScreenRect = newPlacedBbox
    ? emrBboxToScreenRect(newPlacedBbox, pageSize, 0)
    : null;
  const markEl = newScreenRect ? await buildDefMarkEl(symbolId, newScreenRect, page, pageSize) : null;
  if (markEl) newDefEls.push(markEl);
  const lineEl = newScreenRect ? await buildDefLineEl(symbolId, newScreenRect, page, pageSize) : null;
  if (lineEl) newDefEls.push(lineEl);

  // 6. Insert the new definition. Nothing old to delete here — the source
  // reference stays exactly as it is; only its link/warning change (step 8).
  const insRes: any = await PluginFileAPI.insertElements(filePath, page, newDefEls);
  if (!insRes?.success) {
    console.error(`${LOG} recoverOrphanAction: insertElements(def) failed`, insRes);
    return 'Failed to insert new term strokes.';
  }

  // REQ-114: strip (never delete — same principle as REQ-119) any stale
  // definition content, so it doesn't resurface as this recovery's content
  // — B-061: note-wide, not just this recovery page.
  const staleContentGroups: Array<{contentPage: number; els: any[]}> = [
    {contentPage: page, els: staleContentOnRecoveryPage.map(t => t.el)},
  ];
  for (const contentPage of otherStaleContentPages) {
    const tagged = await resolveSymbolElementsOnPage(filePath, contentPage, symbolId, ['defcontent']);
    staleContentGroups.push({contentPage, els: tagged.map(t => t.el)});
  }
  for (const {contentPage, els} of staleContentGroups) {
    if (els.length === 0) continue;
    for (const el of els) el.userData = '';
    const untagRes: any = await PluginFileAPI.modifyElements(filePath, contentPage, els);
    if (!untagRes?.success) {
      console.error(`${LOG} recoverOrphanAction: modifyElements (untag stale content) failed page=${contentPage}`, untagRes);
      return 'Failed to clear stale definition.';
    }
  }

  // B-054: the recreated def/marker ink must be visible to hitTestDef
  // immediately — the recovery trigger itself (lassoing the orphaned
  // reference) guarantees this exact page was just loaded into the
  // cache moments before this insert, so without this call the tap-on-def
  // spotlight would never fire for the recovered symbol.
  invalidatePage(page);
  await reloadNote();

  // 7. Capture a preview PNG of the new definition (same pattern as
  // defineAction/renameAction — works here because the new definition is
  // always on the currently-displayed page).
  let previewPath: string | undefined;
  if (newPlacedBbox) {
    const isOwnInk = (el: any) => {
      const t = parseTag(el?.userData);
      return (t.kind === 'def' || t.kind === 'defm') && t.id === symbolId;
    };
    previewPath = await captureTermPreview(filePath, page, symbolId, 'recoverOrphanAction', newDefEls.filter(isOwnInk).length);
  }

  // 8. Relink every reference to the new definition page, and clear their ⚠
  // markers — grouped by page (CR-007-style batching: one read per page,
  // regardless of how many refs it holds).
  const refsByPage = new Map<number, OrphanRefLocation[]>();
  for (const ref of group.refs) {
    const list = refsByPage.get(ref.page) ?? [];
    list.push(ref);
    refsByPage.set(ref.page, list);
  }
  // CR-017: several native round trips per page — the slow part.
  let pageGroupIdx = 0;
  const totalPageGroups = refsByPage.size;
  for (const [refPage, refs] of refsByPage) {
    pageGroupIdx++;
    await relinkRefsOnPage(filePath, refPage, page, symbolId, refs, pageGroupIdx, totalPageGroups);
  }

  // 9. Persist the recovered symbol record — re-establishes the table entry
  // healTable had pruned while this symbol was orphaned.
  await upsertSymbol(filePath, {
    id: symbolId, defPage: page,
    refs: group.refs.map(r => ({page: r.page, refId: r.refId})),
    previewPath,
  });

  await reloadNote();

  forgetOrphanGroup(filePath, symbolId); // CR-001: resolved by the plugin itself
  console.log(`${LOG} recoverOrphanAction: recovered id=${symbolId} defPage=${page} refs=${group.refs.length}`);
  return null;
}

// Points every reference on one page at the recovered definition and
// removes this term's ⚠ markers there. Reference ink is never touched
// (REQ-099) — it already matches the new definition, a copy of one of
// these references' own ink. CR-058: links go through the shared writer
// (old link first — a stroke takes one link only, B-079; saved after the
// delete; verified).
async function relinkRefsOnPage(
  filePath: string,
  refPage: number,
  newDefPage: number,
  symbolId: string,
  refs: OrphanRefLocation[],
  pageGroupIdx: number,
  totalPageGroups: number,
): Promise<void> {
  updateBusyText(`Relinking ${refs.length} reference(s) (page ${pageGroupIdx} of ${totalPageGroups} pages with references)…`);
  const res: any = await getElements(filePath, refPage);
  const warnNums = (res?.success ? (res.result ?? []) : [])
    .filter((el: any) => { const t: any = parseTag(el?.userData); return t.kind === 'warn' && t.id === symbolId; })
    .map((el: any) => el.numInPage as number);
  if (warnNums.length > 0) await PluginFileAPI.deleteElements(filePath, refPage, warnNums);
  const refIds = [...new Set(refs.map(r => r.refId))];
  await linkReferences(filePath, refPage, refIds.map(refId => ({symbolId, refId, destPage: newDefPage})));
}
