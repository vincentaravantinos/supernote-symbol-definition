import {PluginCommAPI, PluginFileAPI, PointUtils} from 'sn-plugin-lib';
import {
  LOG, ELEMENT_TYPES,
  REPORT_TITLE_TEXT, REPORT_TITLE_FONT_SIZE, REPORT_ROW_FONT_SIZE,
  REPORT_MARGIN_LEFT, REPORT_MARGIN_RIGHT, REPORT_MARGIN_BOTTOM,
  REPORT_TITLE_HEIGHT, REPORT_ROW_HEIGHT, REPORT_PREVIEW_WIDTH, REPORT_PREVIEW_HEIGHT,
  REPORT_GROUP_GAP,
} from '../constants';
import {OrphanGroup, PageSize} from '../model/types';
import {buildReportTag} from '../utils/tags';
import {serializeStroke, buildStroke, strokesBoundingBoxEMR, getPageSizeOrDefault} from '../utils/elementSerializer';
import {resolveRefInstanceOnPage, resolveReflinkInstanceStrokes} from './resolve';
import {findOrphanedReferences} from './symbolTable';
import {checkOrphanedRefs} from './orphanWarning';

export async function buildTitleEl(page: number, pageSize: PageSize, titleText: string, tag: string): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;
  el.textBox = {
    fontSize:           REPORT_TITLE_FONT_SIZE,
    textContentFull:    titleText,
    textRect:           {left: REPORT_MARGIN_LEFT, top: 20, right: pageSize.width - REPORT_MARGIN_RIGHT, bottom: REPORT_TITLE_HEIGHT},
    textAlign:          0,
    textBold:           1,
    textItalics:        0,
    textFrameWidthType: 0,
    textFrameStyle:     0,
    textEditable:       0,
  };
  el.userData = tag;
  el.pageNum  = page;
  return el;
}

// Copies one representative reference's own strokes (shrunk to fit) as a
// visual preview of the group's now-undefined symbol, positioned at `top`.
export async function buildGroupPreviewEls(
  filePath: string,
  group: OrphanGroup,
  reportPage: number,
  reportPageSize: PageSize,
  top: number,
  tag: string,
): Promise<any[]> {
  const ref = group.refs[0];
  // B-042: several copy-pasted, not-yet-disambiguated duplicates can
  // share one refId — resolving by refId alone would return every
  // copy's strokes combined into one oversized preview. Resolve just
  // this one instance's own strokes via its reflink's controlTrailNums
  // when available; fall back to the old by-tag lookup otherwise (e.g.
  // a genuinely orphaned single reference with no duplicates).
  const tagged = ref.reflinkNumInPage !== undefined
    ? await resolveReflinkInstanceStrokes(filePath, ref.page, ref.reflinkNumInPage)
    : await resolveRefInstanceOnPage(filePath, ref.page, group.symbolId, ref.refId);
  if (tagged.length === 0) return [];

  const serialized = (
    await Promise.all(tagged.map(t => serializeStroke(t.el)))
  ).filter((s): s is NonNullable<typeof s> => s !== null);
  if (serialized.length === 0) return [];

  // Bbox in the report page's own native EMR space — we're placing this
  // copy there, not on the reference's original page.
  const bbox = strokesBoundingBoxEMR(serialized, reportPageSize);
  if (!bbox) return [];

  // EMR axes are swapped (and one flipped) relative to screen px — see
  // emrBboxToScreenRect (SDK_DOC.md "lassoElements"): EMR-X maps to screen
  // height, EMR-Y maps to screen width (with a W-flip). This is that
  // formula's exact inverse: given a desired screen box, find the
  // scale+delta that place the bbox there.
  const pageMaxX = PointUtils.getRealMaxX(reportPageSize);
  const pageMaxY = PointUtils.getRealMaxY(reportPageSize);
  const W = reportPageSize.width - 1;
  const H = reportPageSize.height - 1;

  const bboxXExtent = bbox.maxX - bbox.minX; // maps to screen height
  const bboxYExtent = bbox.maxY - bbox.minY; // maps to screen width
  const targetHeightEMR = REPORT_PREVIEW_HEIGHT * pageMaxX / H;
  const targetWidthEMR  = REPORT_PREVIEW_WIDTH  * pageMaxY / W;
  const scale = bboxXExtent > 0 && bboxYExtent > 0
    ? Math.min(targetHeightEMR / bboxXExtent, targetWidthEMR / bboxYExtent)
    : 1;

  // top (screen height axis) <-> bbox.minX, no flip.
  // left (screen width axis) <-> bbox.maxY specifically, per the flip —
  // minY determines the *right* edge, not the left one.
  const newEmrMinX = top * pageMaxX / H;
  const newEmrMaxY = (W - REPORT_MARGIN_LEFT) * pageMaxY / W;
  const emrDelta = {
    x: newEmrMinX - bbox.minX * scale,
    y: newEmrMaxY - bbox.maxY * scale,
  };

  const els = await Promise.all(
    serialized.map(s => buildStroke(s, reportPage, tag, emrDelta, reportPageSize, undefined, scale)),
  );
  return els.filter((e): e is NonNullable<typeof e> => e !== null);
}

export async function buildRowLinkEl(
  filePath: string,
  page: number,
  pageSize: PageSize,
  label: string,
  destPage: number,
  top: number,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.LINK);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;
  el.pageNum = page;
  el.link = {
    ...el.link,
    category: 0, // text link
    X: REPORT_MARGIN_LEFT,
    Y: top,
    width: pageSize.width - REPORT_MARGIN_LEFT - REPORT_MARGIN_RIGHT,
    height: REPORT_ROW_HEIGHT - 10,
    style: 1, // solid border — visibly delineates the tappable area
    linkType: 0, // jump to note page
    destPath: filePath,
    destPage,
    fontSize: REPORT_ROW_FONT_SIZE,
    fullText: label,
    showText: label,
    italic: 0,
  };
  return el;
}

export async function buildTruncationEl(page: number, pageSize: PageSize, text: string, top: number): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;
  el.textBox = {
    fontSize:           REPORT_ROW_FONT_SIZE,
    textContentFull:    text,
    textRect:           {left: REPORT_MARGIN_LEFT, top, right: pageSize.width - REPORT_MARGIN_RIGHT, bottom: top + REPORT_ROW_HEIGHT - 10},
    textAlign:          0,
    textBold:           0,
    textItalics:        1,
    textFrameWidthType: 0,
    textFrameStyle:     0,
    textEditable:       0,
  };
  el.pageNum = page;
  return el;
}

export function groupHeight(group: OrphanGroup): number {
  return REPORT_PREVIEW_HEIGHT + group.refs.length * REPORT_ROW_HEIGHT + REPORT_GROUP_GAP;
}

// Shared by orphan/usages reports (B-030): races removeNotePage against a
// timeout so a hung native call can't hang the whole operation. `success`
// is distinct from `timedOut` — a normal (non-hung) native failure isn't a
// timeout, and callers must not treat "didn't time out" as "succeeded".
export async function removeReportPageWithTimeout(
  filePath: string, page: number,
): Promise<{timedOut: boolean; success: boolean}> {
  const removeRes: any = await Promise.race([
    PluginFileAPI.removeNotePage(filePath, page),
    new Promise<{success: false; timedOut: true}>(resolve =>
      setTimeout(() => resolve({success: false, timedOut: true}), 10000)),
  ]);
  console.log(`${LOG} removeReportPageWithTimeout: settled`, removeRes);
  return {timedOut: !!(removeRes as any)?.timedOut, success: !!removeRes?.success};
}

// Shared by orphan/usages reports: removes an existing report page, if any.
// Split from appendFreshReportPage below (rather than one combined
// function) because generateOrphanReport needs other work — the orphan
// marking loop — to happen between the removal and the fresh insert.
// Returns false only when a removal was actually attempted and failed —
// callers must not proceed as if the old page is gone (page numbers
// downstream assume the shift already happened).
export async function removeOldReportPageIfAny(
  filePath: string, oldPage: number | null, callerLabel: string,
): Promise<boolean> {
  if (oldPage === null) return true;
  const removeRes: any = await PluginFileAPI.removeNotePage(filePath, oldPage);
  console.log(`${LOG} ${callerLabel}: removed old report page=${oldPage} success=${removeRes?.success}`);
  return !!removeRes?.success;
}

// Shared by orphan/usages reports: appends a fresh page at the note's end,
// ready for report content. Returns the new page number, or an error
// message string on failure.
export async function appendFreshReportPage(filePath: string, callerLabel: string): Promise<number | string> {
  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const total: number = totalRes?.result;
  if (typeof total !== 'number') return 'Could not determine the note’s page count.';

  // Use getNoteSystemTemplates' bare `name` — confirmed working. Its `vUri`/
  // `hUri` fields, and getNotePageTemplate's device-specific name, both fail
  // with error 802 (see SDK_DOC.md). Unlike most SDK calls, this one returns
  // the array directly, not wrapped in {success, result}.
  const templatesRes: any = await PluginCommAPI.getNoteSystemTemplates();
  const firstTemplate = Array.isArray(templatesRes) ? templatesRes[0] : templatesRes?.result?.[0];
  const template: string = firstTemplate?.name;
  if (!template) return 'Could not determine a page template to use.';

  const insertPageRes: any = await PluginFileAPI.insertNotePage({notePath: filePath, page: total, template});
  if (!insertPageRes?.success) {
    console.error(`${LOG} ${callerLabel}: insertNotePage failed`, insertPageRes);
    return 'Failed to create the report page.';
  }
  return total;
}

// Generates (or replaces) the orphan-report page: a real page appended to
// the note, grouped by symbol — one ink preview per group (copied from one
// of that group's own orphaned references) followed by one tappable native
// text link per reference in the group. Read-only over the note's actual
// content — only the report page itself is plugin-managed (created/replaced).
export async function generateOrphanReport(filePath: string): Promise<string> {
  const {groups: scannedGroups, reportPage: oldReportPage, inconclusive} = await findOrphanedReferences(filePath);
  if (inconclusive) {
    // The scan gave up early after repeated fetch failures (B-038) —
    // acting on its result (removing the existing report, or generating a
    // new one) risks doing so from an incomplete picture of the note.
    // Leave everything untouched and ask the user to retry.
    console.warn(`${LOG} generateOrphanReport: scan was inconclusive — not touching the report`);
    return 'Could not scan the note reliably right now — please try again.';
  }
  if (scannedGroups.length === 0) {
    if (oldReportPage !== null) {
      const {timedOut, success} = await removeReportPageWithTimeout(filePath, oldReportPage);
      if (timedOut) return 'Timed out removing the previous report page.';
      if (!success) return 'No orphaned references found, but failed to remove the previous report page — please try again.';
      // Unlike the regenerate-with-orphans path, nothing else mutates the
      // note afterward here, so nothing else would trigger a refresh —
      // reload explicitly or the removal doesn't visibly finalize.
      await PluginCommAPI.reloadFile();
      return 'No orphaned references found. Previous report removed.';
    }
    return 'No orphaned references found.';
  }

  // Removed before computing the page-number shift below — that shift
  // assumes the removal actually happened, so a failure here must bail
  // out before anything downstream acts on now-incorrect page numbers
  // (stale marking, links pointing at the wrong page, a second report
  // page left alongside the still-existing old one).
  const removed = await removeOldReportPageIfAny(filePath, oldReportPage, 'generateOrphanReport');
  if (!removed) return 'Failed to remove the previous report page — please try again.';

  // Page numbers above were captured before the removal above. Removing a
  // single page at oldReportPage shifts every later page down by exactly
  // one — adjust here instead of re-scanning after removal (same result,
  // one scan instead of two).
  const groups = oldReportPage === null
    ? scannedGroups
    : scannedGroups.map(g => ({
        ...g,
        refs: g.refs.map(r => r.page > oldReportPage ? {...r, page: r.page - 1} : r),
      }));

  // Warn every orphan immediately, same as the tap-triggered path — the
  // user shouldn't have to visit and tap each page just to see the marker
  // for something the report already found. Must run after the removal
  // above: `groups`' page numbers are already adjusted for that shift
  // (B-021 — checking them before the real removal reads the wrong page).
  const orphanPages = new Set(groups.flatMap(g => g.refs.map(r => r.page)));
  let markedPages = 0;
  const totalOrphanPages = orphanPages.size;
  for (const p of orphanPages) {
    markedPages++;
    await checkOrphanedRefs(filePath, p, markedPages, totalOrphanPages);
  }

  const pageOrError = await appendFreshReportPage(filePath, 'generateOrphanReport');
  if (typeof pageOrError === 'string') return pageOrError;
  const reportPage = pageOrError;

  const pageSize = await getPageSizeOrDefault(filePath, reportPage);

  // Cap by whole groups fitting the available vertical space — never split
  // a group's rows across the cutoff.
  const availableHeight = pageSize.height - REPORT_TITLE_HEIGHT - REPORT_MARGIN_BOTTOM;
  const includedGroups: OrphanGroup[] = [];
  let usedHeight = 0;
  for (const group of groups) {
    const h = groupHeight(group);
    if (usedHeight + h > availableHeight) break;
    usedHeight += h;
    includedGroups.push(group);
  }
  let truncatedGroupCount = groups.length - includedGroups.length;

  const titleEl = await buildTitleEl(reportPage, pageSize, REPORT_TITLE_TEXT, buildReportTag());
  const elements: any[] = titleEl ? [titleEl] : [];

  let y = REPORT_TITLE_HEIGHT;
  for (const group of includedGroups) {
    const previewEls = await buildGroupPreviewEls(filePath, group, reportPage, pageSize, y, buildReportTag());
    elements.push(...previewEls);
    y += REPORT_PREVIEW_HEIGHT;

    for (let i = 0; i < group.refs.length; i++) {
      const ref = group.refs[i];
      const label = `Ref ${i + 1}/${group.refs.length} · page ${ref.page + 1}`;
      const rowEl = await buildRowLinkEl(filePath, reportPage, pageSize, label, ref.page, y);
      if (rowEl) elements.push(rowEl);
      y += REPORT_ROW_HEIGHT;
    }
    y += REPORT_GROUP_GAP;
  }

  // B-040: a single group whose own reference count alone exceeds one
  // page's available height would otherwise leave includedGroups empty
  // and the report showing nothing at all. Fall back to truncating that
  // group's own rows instead, so at least some real content shows.
  if (includedGroups.length === 0 && groups.length > 0) {
    const group = groups[0];
    truncatedGroupCount = groups.length - 1;
    const reserveOuterNote = truncatedGroupCount > 0 ? REPORT_ROW_HEIGHT : 0;
    const rowSpace = availableHeight - REPORT_PREVIEW_HEIGHT - REPORT_GROUP_GAP - reserveOuterNote;
    let fittableRows = Math.max(0, Math.floor(rowSpace / REPORT_ROW_HEIGHT));
    const needsOwnNote = fittableRows < group.refs.length;
    if (needsOwnNote) fittableRows = Math.max(0, fittableRows - 1);

    const previewEls = await buildGroupPreviewEls(filePath, group, reportPage, pageSize, y, buildReportTag());
    elements.push(...previewEls);
    y += REPORT_PREVIEW_HEIGHT;

    for (let i = 0; i < fittableRows; i++) {
      const ref = group.refs[i];
      const label = `Ref ${i + 1}/${group.refs.length} · page ${ref.page + 1}`;
      const rowEl = await buildRowLinkEl(filePath, reportPage, pageSize, label, ref.page, y);
      if (rowEl) elements.push(rowEl);
      y += REPORT_ROW_HEIGHT;
    }

    if (needsOwnNote) {
      const text = `+${group.refs.length - fittableRows} more reference(s) for this term — resolve some and re-run`;
      const ownNoteEl = await buildTruncationEl(reportPage, pageSize, text, y);
      if (ownNoteEl) elements.push(ownNoteEl);
      y += REPORT_ROW_HEIGHT;
    }
    y += REPORT_GROUP_GAP;
  }

  if (truncatedGroupCount > 0) {
    const text = `+${truncatedGroupCount} more group(s) — resolve some and re-run`;
    const truncationEl = await buildTruncationEl(reportPage, pageSize, text, y);
    if (truncationEl) elements.push(truncationEl);
  }

  if (elements.length === 0) {
    console.error(`${LOG} [B-049] generateOrphanReport: elements empty — titleEl=${!!titleEl} groups=${groups.length} includedGroups=${includedGroups.length} truncatedGroupCount=${truncatedGroupCount}`);
    return 'Failed to build the report page content.';
  }

  console.log(`${LOG} [B-049] generateOrphanReport: about to insertElements — count=${elements.length}`);
  const insRes: any = await PluginFileAPI.insertElements(filePath, reportPage, elements);
  if (!insRes?.success) {
    console.error(`${LOG} [B-049] generateOrphanReport: insertElements failed — count=${elements.length}`, insRes);
    return 'Failed to write the report page content.';
  }

  await PluginCommAPI.reloadFile();
  console.log(`${LOG} generateOrphanReport: page=${reportPage} groups=${includedGroups.length} truncated=${truncatedGroupCount}`);
  return 'Report added to last page.';
}
