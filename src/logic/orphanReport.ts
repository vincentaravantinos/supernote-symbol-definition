import {PluginCommAPI, PluginFileAPI} from 'sn-plugin-lib';
import {
  LOG, ELEMENT_TYPES,
  REPORT_TITLE_TEXT, REPORT_MAX_ROWS, REPORT_TITLE_FONT_SIZE, REPORT_ROW_FONT_SIZE,
  REPORT_MARGIN_LEFT, REPORT_MARGIN_RIGHT, REPORT_TITLE_HEIGHT, REPORT_ROW_HEIGHT,
} from '../constants';
import {PageSize} from '../model/types';
import {buildReportTag} from '../utils/tags';
import {findOrphanedReferences} from './symbolTable';

interface ReportRow {
  label: string;
  destPage: number;
}

// Flatten OrphanGroup[] into one row per individual reference (not per
// group) — each gets its own tappable link, since each may be on a
// different page. Rows stay in the groups' existing page-sorted order.
function buildRows(groups: {symbolId: string; refs: {page: number; refId: string}[]}[]): ReportRow[] {
  const rows: ReportRow[] = [];
  groups.forEach((group, groupIdx) => {
    group.refs.forEach((ref, refIdx) => {
      rows.push({
        label: `Symbol ${groupIdx + 1} — ref ${refIdx + 1}/${group.refs.length} · page ${ref.page + 1}`,
        destPage: ref.page,
      });
    });
  });
  return rows;
}

async function buildTitleEl(page: number, pageSize: PageSize): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;
  el.textBox = {
    fontSize:           REPORT_TITLE_FONT_SIZE,
    textContentFull:    REPORT_TITLE_TEXT,
    textRect:           {left: REPORT_MARGIN_LEFT, top: 20, right: pageSize.width - REPORT_MARGIN_RIGHT, bottom: REPORT_TITLE_HEIGHT},
    textAlign:          0,
    textBold:           1,
    textItalics:        0,
    textFrameWidthType: 0,
    textFrameStyle:     0,
    textEditable:       0,
  };
  el.userData = buildReportTag();
  el.pageNum  = page;
  return el;
}

async function buildRowLinkEl(
  filePath: string,
  page: number,
  pageSize: PageSize,
  row: ReportRow,
  rowIndex: number,
): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.LINK);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;
  const top = REPORT_TITLE_HEIGHT + rowIndex * REPORT_ROW_HEIGHT;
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
    destPage: row.destPage,
    fontSize: REPORT_ROW_FONT_SIZE,
    fullText: row.label,
    showText: row.label,
    italic: 0,
  };
  return el;
}

async function buildTruncationEl(page: number, pageSize: PageSize, extraCount: number, rowIndex: number): Promise<any | null> {
  const res: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!res?.success || !res.result) return null;
  const el: any = res.result;
  const top = REPORT_TITLE_HEIGHT + rowIndex * REPORT_ROW_HEIGHT;
  el.textBox = {
    fontSize:           REPORT_ROW_FONT_SIZE,
    textContentFull:    `+${extraCount} more — resolve some and re-run`,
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

// Generates (or replaces) the orphan-report page: a real page appended to
// the note, with one tappable native text link per orphaned reference.
// Read-only over the note's actual content — only the report page itself
// is plugin-managed (created/replaced).
export async function generateOrphanReport(filePath: string): Promise<string> {
  const {groups, reportPage: oldReportPage} = await findOrphanedReferences(filePath);
  if (groups.length === 0) return 'No orphaned references found.';

  const allRows = buildRows(groups);
  const rows = allRows.slice(0, REPORT_MAX_ROWS);
  const extraCount = allRows.length - rows.length;

  if (oldReportPage !== null) {
    const removeRes: any = await PluginFileAPI.removeNotePage(filePath, oldReportPage);
    console.log(`${LOG} generateOrphanReport: removed old report page=${oldReportPage} success=${removeRes?.success}`);
  }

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
    console.error(`${LOG} generateOrphanReport: insertNotePage failed`, insertPageRes);
    return 'Failed to create the report page.';
  }
  const reportPage = total;

  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, reportPage);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  const titleEl = await buildTitleEl(reportPage, pageSize);
  const rowEls = await Promise.all(rows.map((row, i) => buildRowLinkEl(filePath, reportPage, pageSize, row, i)));
  const truncationEl = extraCount > 0 ? await buildTruncationEl(reportPage, pageSize, extraCount, rows.length) : null;

  const elements = [titleEl, ...rowEls, truncationEl].filter((e): e is NonNullable<typeof e> => e !== null);
  if (elements.length === 0) return 'Failed to build the report page content.';

  const insRes: any = await PluginFileAPI.insertElements(filePath, reportPage, elements);
  if (!insRes?.success) {
    console.error(`${LOG} generateOrphanReport: insertElements failed`, insRes);
    return 'Failed to write the report page content.';
  }

  await PluginCommAPI.reloadFile();
  console.log(`${LOG} generateOrphanReport: page=${reportPage} rows=${rows.length} truncated=${extraCount}`);
  return `Report generated — see page ${reportPage + 1}.`;
}
