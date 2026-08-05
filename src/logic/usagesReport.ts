import {PluginCommAPI, PluginFileAPI} from 'sn-plugin-lib';
import {
  LOG,
  USAGES_REPORT_TITLE_TEXT,
  REPORT_MARGIN_BOTTOM, REPORT_TITLE_HEIGHT, REPORT_ROW_HEIGHT,
  REPORT_PREVIEW_HEIGHT, REPORT_GROUP_GAP,
} from '../constants';
import {OrphanGroup, PageSize} from '../model/types';
import {buildUsagesReportTag} from '../utils/tags';
import {ensureHealthy, findReportPage} from './symbolTable';
import {buildTitleEl, buildGroupPreviewEls, buildRowLinkEl, buildTruncationEl} from './orphanReport';
import {invalidateAllLoadedPages} from './refRectCache';
import {updateBusyText} from './pickerBridge';

// Generates (or replaces) the usages-report page for one symbol: a real page
// appended to the note, with an ink preview of the symbol's own definition
// followed by one tappable native text link per usage (CR-002). Unlike the
// orphan report, there is always exactly one "group" here (this symbol's own
// references) — the report always uses the single-oversized-group row-
// truncation approach (see BUGS/B-040.md), never the whole-groups cap, since
// there's only ever one group to render.
export async function generateUsagesReport(filePath: string, symbolId: string): Promise<string> {
  // B-047: force the full disambiguating scan — this report reads sym.refs
  // directly, so a cross-page copy-pasted duplicate not yet disambiguated
  // would otherwise be silently undercounted (same root cause as B-046).
  const {table, duplicateDefs} = await ensureHealthy(filePath, {forceFullScan: true});
  // B-054 extension: this scan already re-read every page's tags fresh —
  // piggyback on that cost to clear stale hit-rects note-wide.
  invalidateAllLoadedPages();
  // B-048/REQ-078: more than one physical definition for this symbol is a
  // genuine conflict (unlike duplicate references) — refuse rather than
  // guess which copy is authoritative.
  const dupPages = duplicateDefs.get(symbolId);
  if (dupPages) {
    return `This term has more than one physical copy (pages ${dupPages.map(p => p + 1).join(', ')}) — delete all but one before generating a usages report.`;
  }
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Term not found — it may have been deleted.';

  const oldPage = await findReportPage(filePath, 'usagesReport');

  if (sym.refs.length === 0) {
    if (oldPage !== null) {
      console.log(`${LOG} generateUsagesReport: about to removeNotePage(${oldPage})`);
      const removeRes: any = await Promise.race([
        PluginFileAPI.removeNotePage(filePath, oldPage),
        new Promise<{success: false; timedOut: true}>(resolve =>
          setTimeout(() => resolve({success: false, timedOut: true}), 10000)),
      ]);
      console.log(`${LOG} generateUsagesReport: removeNotePage settled`, removeRes);
      if ((removeRes as any)?.timedOut) {
        return 'Timed out removing the previous report page.';
      }
      await PluginCommAPI.reloadFile();
      return 'No usages found for this term. Previous report removed.';
    }
    return 'No usages found for this term.';
  }

  // Page numbers above were captured before any removal below — adjust here
  // instead of re-reading the table after removal (same shift logic as
  // generateOrphanReport).
  const refs = oldPage === null
    ? sym.refs
    : sym.refs.map(r => r.page > oldPage ? {...r, page: r.page - 1} : r);

  if (oldPage !== null) {
    const removeRes: any = await PluginFileAPI.removeNotePage(filePath, oldPage);
    console.log(`${LOG} generateUsagesReport: removed old report page=${oldPage} success=${removeRes?.success}`);
  }

  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const total: number = totalRes?.result;
  if (typeof total !== 'number') return 'Could not determine the note’s page count.';

  const templatesRes: any = await PluginCommAPI.getNoteSystemTemplates();
  const firstTemplate = Array.isArray(templatesRes) ? templatesRes[0] : templatesRes?.result?.[0];
  const template: string = firstTemplate?.name;
  if (!template) return 'Could not determine a page template to use.';

  const insertPageRes: any = await PluginFileAPI.insertNotePage({notePath: filePath, page: total, template});
  if (!insertPageRes?.success) {
    console.error(`${LOG} generateUsagesReport: insertNotePage failed`, insertPageRes);
    return 'Failed to create the report page.';
  }
  const reportPage = total;

  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, reportPage);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  const group: OrphanGroup = {symbolId: sym.id, refs};
  const availableHeight = pageSize.height - REPORT_TITLE_HEIGHT - REPORT_MARGIN_BOTTOM;

  const titleEl = await buildTitleEl(reportPage, pageSize, USAGES_REPORT_TITLE_TEXT, buildUsagesReportTag());
  const elements: any[] = titleEl ? [titleEl] : [];

  let y = REPORT_TITLE_HEIGHT;
  const rowSpace = availableHeight - REPORT_PREVIEW_HEIGHT - REPORT_GROUP_GAP;
  const maxFittableRows = Math.max(0, Math.floor(rowSpace / REPORT_ROW_HEIGHT));
  const needsNote = maxFittableRows < group.refs.length;
  // Unlike orphanReport.ts's B-040 branch (only reached once a group is
  // already known not to fit whole, guaranteeing maxFittableRows <
  // refs.length), this path is always taken — cap explicitly, or a
  // comfortably-fitting symbol with few usages would loop past the end of
  // group.refs (maxFittableRows can exceed refs.length when there's room
  // to spare).
  const fittableRows = needsNote ? Math.max(0, maxFittableRows - 1) : group.refs.length;

  const previewEls = await buildGroupPreviewEls(filePath, group, reportPage, pageSize, y, buildUsagesReportTag());
  elements.push(...previewEls);
  y += REPORT_PREVIEW_HEIGHT;

  for (let i = 0; i < fittableRows; i++) {
    const ref = group.refs[i];
    updateBusyText(`Adding usage ${i + 1} of ${group.refs.length}…`);
    const label = `Ref ${i + 1}/${group.refs.length} · page ${ref.page + 1}`;
    const rowEl = await buildRowLinkEl(filePath, reportPage, pageSize, label, ref.page, y);
    if (rowEl) elements.push(rowEl);
    y += REPORT_ROW_HEIGHT;
  }

  if (needsNote) {
    const text = `+${group.refs.length - fittableRows} more usage(s) — not shown`;
    const noteEl = await buildTruncationEl(reportPage, pageSize, text, y);
    if (noteEl) elements.push(noteEl);
    y += REPORT_ROW_HEIGHT;
  }

  if (elements.length === 0) return 'Failed to build the report page content.';

  const insRes: any = await PluginFileAPI.insertElements(filePath, reportPage, elements);
  if (!insRes?.success) {
    console.error(`${LOG} generateUsagesReport: insertElements failed`, insRes);
    return 'Failed to write the report page content.';
  }

  await PluginCommAPI.reloadFile();
  console.log(`${LOG} generateUsagesReport: page=${reportPage} usages=${group.refs.length} shown=${fittableRows}`);
  return 'Usages report added to last page.';
}
