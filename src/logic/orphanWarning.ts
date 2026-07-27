import {PluginFileAPI, PluginCommAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES, TAG_DEF, WARN_GLYPH, WARN_FONT_SIZE, WARN_SIZE} from '../constants';
import {PageSize} from '../model/types';
import {parseTag, buildWarnTag} from '../utils/tags';
import {serializeStroke, strokesBoundingBoxEMR} from '../utils/elementSerializer';
import {getOrCreateTable} from './symbolTable';
import {emrBboxToScreenRect} from './refRectCache';

function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

export async function checkOrphanedRefs(filePath: string, page: number): Promise<void> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return;
  const elements: any[] = res.result ?? [];

  // Keyed by "symbolId:refId" — one bucket per reference *instance*, not
  // per symbol, so a page with several references to the same symbol gets
  // one marker each rather than a single marker spanning all of them.
  const refsByInstance = new Map<string, {symbolId: string; refId: string; strokes: any[]}>();
  const alreadyWarned = new Set<string>();

  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind === 'ref') {
      const key = `${tag.id}:${tag.refId}`;
      const entry = refsByInstance.get(key) ?? {symbolId: tag.id, refId: tag.refId, strokes: []};
      entry.strokes.push(el);
      refsByInstance.set(key, entry);
    } else if (tag.kind === 'warn') {
      alreadyWarned.add(`${tag.id}:${tag.refId}`);
    }
  }

  if (refsByInstance.size === 0) return;

  const table = await getOrCreateTable(filePath);
  const toWarn: Array<{symbolId: string; refId: string; strokes: any[]}> = [];
  const defExistsCache = new Map<string, boolean>();

  for (const {symbolId, refId, strokes} of refsByInstance.values()) {
    if (alreadyWarned.has(`${symbolId}:${refId}`)) continue;

    const sym = table.symbols.find(s => s.id === symbolId);
    if (!sym) {
      toWarn.push({symbolId, refId, strokes});
      continue;
    }

    let defExists = defExistsCache.get(symbolId);
    if (defExists === undefined) {
      defExists = await hasDefOnDisk(filePath, sym.defPage, symbolId);
      defExistsCache.set(symbolId, defExists);
    }
    if (!defExists) {
      toWarn.push({symbolId, refId, strokes});
    }
  }

  if (toWarn.length === 0) return;

  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  let inserted = 0;
  for (const {symbolId, refId, strokes} of toWarn) {
    const ok = await insertWarnText(filePath, page, symbolId, refId, strokes, pageSize);
    if (ok) inserted++;
  }

  if (inserted > 0) {
    await PluginCommAPI.reloadFile();
    console.log(`${LOG} checkOrphanedRefs: placed ${inserted} warning(s) on page=${page}`);
  }
}

async function hasDefOnDisk(filePath: string, defPage: number, symbolId: string): Promise<boolean> {
  const res: any = await getElements(filePath, defPage);
  if (!res?.success) return false;
  const prefix = TAG_DEF + symbolId;
  return (res.result ?? []).some(
    (el: any) => typeof el?.userData === 'string' && el.userData.startsWith(prefix),
  );
}

async function insertWarnText(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
  refStrokes: any[],
  pageSize: PageSize,
): Promise<boolean> {
  const serialized = await Promise.all(refStrokes.map(el => serializeStroke(el)));
  const valid = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(valid, pageSize);
  if (!emrBbox) return false;

  const pageMaxX = valid[0]?.srcMaxX || PointUtils.getRealMaxX(pageSize);
  const pageMaxY = valid[0]?.srcMaxY || PointUtils.getRealMaxY(pageSize);
  const screenRect = emrBboxToScreenRect(emrBbox, pageSize, pageMaxX, pageMaxY);

  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.TEXT);
  if (!cr?.success || !cr.result) return false;

  const W = pageSize.width - 1;
  const H = pageSize.height - 1;
  const left = Math.round(Math.min(W - WARN_SIZE, Math.max(0, screenRect.right)));
  const top  = Math.round(Math.min(H - WARN_SIZE, Math.max(0, screenRect.top - WARN_SIZE / 2)));

  const el: any = cr.result;
  el.textBox = {
    fontSize: WARN_FONT_SIZE,
    textContentFull: WARN_GLYPH,
    textRect: {left, top, right: left + WARN_SIZE, bottom: top + WARN_SIZE},
    textAlign: 0,
    textBold: 0,
    textItalics: 0,
    textFrameWidthType: 0,
    textFrameStyle: 0,
    textEditable: 0,
  };
  el.userData = buildWarnTag(symbolId, refId);
  el.pageNum = page;

  const insRes: any = await PluginFileAPI.insertElements(filePath, page, [el]);
  if (!insRes?.success) {
    console.error(`${LOG} insertWarnText: insertElements failed`, insRes);
    return false;
  }
  return true;
}
