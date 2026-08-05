import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PluginManager, PointUtils} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {OrphanRefLocation, PageSize} from '../model/types';
import {buildDefTag, buildDefmTag, parseTag} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl} from '../utils/elementSerializer';
import {upsertSymbol, findOrphanedReferences} from './symbolTable';
import {resolveSymbolElementsOnPage} from './resolve';
import {invalidatePage} from './refRectCache';
import {emrBboxToScreenRect} from './refRectCache';
import {buildStrokeLinkEl} from '../utils/strokeLink';
import {updateBusyText} from './pickerBridge';

// Note: PluginFileAPI.getElements has reversed argument order vs. all other
// file APIs: getElements(page, notePath) — see SDK_DOC.
function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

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
    return 'No orphaned references found for this symbol — it may already have been resolved.';
  }

  // 2. Serialize the source ink.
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
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};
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
  if (newDefEls.length === 0) return 'Failed to build new definition strokes.';

  const newPlacedBbox = bbox ? {
    minX: bbox.minX + emrDelta.x, minY: bbox.minY + emrDelta.y,
    maxX: bbox.maxX + emrDelta.x, maxY: bbox.maxY + emrDelta.y,
  } : null;
  const newScreenRect = newPlacedBbox
    ? emrBboxToScreenRect(newPlacedBbox, pageSize, pageMaxX, pageMaxY, 0)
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
    return 'Failed to insert new definition strokes.';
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
      return 'Failed to clear stale definition content.';
    }
  }

  // B-054: the recreated def/marker ink must be visible to hitTestDef
  // immediately — the recovery trigger itself (lassoing the orphaned
  // reference) guarantees this exact page was just loaded into the
  // cache moments before this insert, so without this call the tap-on-def
  // spotlight would never fire for the recovered symbol.
  invalidatePage(page);
  await PluginCommAPI.reloadFile();

  // 7. Capture a preview PNG of the new definition (same pattern as
  // defineAction/renameAction — works here because the new definition is
  // always on the currently-displayed page).
  let previewPath: string | undefined;
  if (newScreenRect) {
    try {
      const lassoRes: any = await PluginCommAPI.lassoElements(newScreenRect);
      if (lassoRes?.success) {
        const pluginDir = await PluginManager.getPluginDirPath();
        if (!pluginDir) throw new Error('no plugin dir');
        const previewFile = `${pluginDir}/preview_${symbolId}.png`;
        const prevRes: any = await PluginCommAPI.generateLassoPreview(previewFile);
        if (prevRes?.success && prevRes.result?.imagePath) previewPath = prevRes.result.imagePath;
        await PluginCommAPI.setLassoBoxState(2);
      }
    } catch (e) {
      console.warn(`${LOG} recoverOrphanAction: preview capture threw`, e);
    }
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

  // 10. Final reload.
  await PluginCommAPI.reloadFile();

  // CR-037: convenience — lasso the recovered definition so it's
  // immediately ready to drag/reposition, no manual selection needed.
  // Deliberately the very last action (see useSymbolAction.ts's own
  // CR-037 comment for the SDK_DOC.md reasoning) — nothing mutates the
  // note after this. Union with the marker's and underline's own final
  // geometry (not re-derived offset math) so the lasso covers all three,
  // not just the def ink itself — padded a little since lasso selection
  // is fully-inside-only (SDK_DOC.md) and the underline is a zero-height
  // line that would otherwise sit exactly on the rect's edge.
  if (newScreenRect) {
    let lassoRect = {...newScreenRect};
    const markRect = markEl?.textBox?.textRect;
    if (markRect) {
      lassoRect = {
        left: Math.min(lassoRect.left, markRect.left),
        top: Math.min(lassoRect.top, markRect.top),
        right: Math.max(lassoRect.right, markRect.right),
        bottom: Math.max(lassoRect.bottom, markRect.bottom),
      };
    }
    const linePoints = lineEl?.geometry?.points;
    if (linePoints?.length) {
      const xs = linePoints.map((p: any) => p.x);
      const ys = linePoints.map((p: any) => p.y);
      lassoRect = {
        left: Math.min(lassoRect.left, ...xs),
        top: Math.min(lassoRect.top, ...ys),
        right: Math.max(lassoRect.right, ...xs),
        bottom: Math.max(lassoRect.bottom, ...ys),
      };
    }
    const pad = 10;
    lassoRect = {
      left: lassoRect.left - pad, top: lassoRect.top - pad,
      right: lassoRect.right + pad, bottom: lassoRect.bottom + pad,
    };
    try { await PluginCommAPI.lassoElements(lassoRect); } catch {}
  }

  console.log(`${LOG} recoverOrphanAction: recovered id=${symbolId} defPage=${page} refs=${group.refs.length}`);
  return null;
}

// Rebuilds the stroke link for every reference on one page to point at the
// newly recovered definition, and removes any ⚠ warning marker for this
// symbol on that page. Reference ink itself is never touched (REQ-099) — it
// already matches the new definition, since that definition is a copy of
// one of these references' own ink.
async function relinkRefsOnPage(
  filePath: string,
  refPage: number,
  newDefPage: number,
  symbolId: string,
  refs: OrphanRefLocation[],
  pageGroupIdx: number,
  totalPageGroups: number,
): Promise<void> {
  const res: any = await getElements(filePath, refPage);
  const elements: any[] = res?.success ? (res.result ?? []) : [];
  const byNumInPage = new Map<number, any>();
  for (const el of elements) byNumInPage.set(el.numInPage, el);

  const toDelete = new Set<number>();
  // Every ⚠ marker for this symbol on this page is being cleared regardless
  // of which specific duplicate instance it belonged to (B-042: the warn tag
  // alone can't distinguish physical copies, and all of them are becoming
  // un-orphaned together in this same call anyway).
  for (const el of elements) {
    const t = parseTag(el?.userData);
    if (t.kind === 'warn' && t.id === symbolId) toDelete.add(el.numInPage as number);
  }

  const newLinks: any[] = [];
  let refIdx = 0;
  for (const ref of refs) {
    refIdx++;
    updateBusyText(`Relinking reference ${refIdx} of ${refs.length} (page ${pageGroupIdx} of ${totalPageGroups} pages with references)…`);
    let controlNums: number[];
    if (ref.reflinkNumInPage !== undefined) {
      // B-042: resolve this specific physical instance via its own reflink's
      // controlTrailNums, not by shared tag (duplicates share one refId).
      const linkEl = byNumInPage.get(ref.reflinkNumInPage);
      controlNums = ((linkEl?.link?.controlTrailNums as number[] | undefined) ?? [])
        .filter(n => byNumInPage.has(n));
      toDelete.add(ref.reflinkNumInPage);
    } else {
      controlNums = elements
        .filter(el => { const t = parseTag(el?.userData); return t.kind === 'ref' && t.id === symbolId && t.refId === ref.refId; })
        .map(el => el.numInPage as number);
      for (const el of elements) {
        const t = parseTag(el?.userData);
        if (t.kind === 'reflink' && t.id === symbolId && t.refId === ref.refId) toDelete.add(el.numInPage as number);
      }
    }
    if (controlNums.length === 0) {
      console.warn(`${LOG} relinkRefsOnPage: no strokes found for refId=${ref.refId} page=${refPage}`);
      continue;
    }
    const linkEl = await buildStrokeLinkEl(filePath, refPage, newDefPage, controlNums, symbolId, ref.refId);
    if (linkEl) newLinks.push(linkEl);
  }

  // Insert before delete (crash-safe ordering, same as every other write here).
  if (newLinks.length > 0) {
    await PluginFileAPI.insertElements(filePath, refPage, newLinks);
  }
  if (toDelete.size > 0) {
    await PluginFileAPI.deleteElements(filePath, refPage, Array.from(toDelete));
  }
}
