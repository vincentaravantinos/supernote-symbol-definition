import {PluginFileAPI, PluginCommAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES, DEF_THICKNESS_MULT} from '../constants';
import {PageSize} from '../model/types';
import {buildDefTag, buildDefmTag} from '../utils/tags';
import {serializeStroke, buildStroke} from '../utils/elementSerializer';
import {upsertSymbol} from './symbolTable';
import {sweepHLOnPage} from './resolve';

function makeSymbolId(): string {
  return 'sym_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export async function defineAction(
  filePath: string,
  page: number,
  elements: any[],
): Promise<string | null> {
  const strokes = elements.filter(e => e?.type === ELEMENT_TYPES.STROKE);
  const skipped = elements.length - strokes.length;
  if (strokes.length === 0) return 'No strokes in selection — please lasso handwriting.';

  // 1. Get page size for EMR rescaling.
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  // 2. Serialize strokes before any mutations.
  const serialized = await Promise.all(strokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validStrokes.length === 0) return 'Failed to read stroke data.';

  // 3. Sweep any stale highlight on this page before mutating.
  await sweepHLOnPage(filePath, page);

  // 4. Dismiss lasso and save before file-level mutations.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  // 5. Build tagged, thickened copies (anchor = first stroke, members = rest).
  const id = makeSymbolId();
  const newEls: any[] = [];
  for (let i = 0; i < validStrokes.length; i++) {
    const userData = i === 0 ? buildDefTag(id) : buildDefmTag(id);
    const el = await buildStroke(
      validStrokes[i],
      page,
      userData,
      {x: 0, y: 0},
      pageSize,
      validStrokes[i].thickness * DEF_THICKNESS_MULT,
    );
    if (el) newEls.push(el);
  }
  if (newEls.length === 0) return 'Failed to build replacement strokes.';

  // 6. Insert new before delete (crash-safe ordering).
  const insRes: any = await PluginFileAPI.insertElements(filePath, page, newEls);
  if (!insRes?.success) {
    console.error(`${LOG} defineAction: insertElements failed`, insRes);
    return 'Failed to insert definition strokes.';
  }

  // 7. Delete originals.
  const originalNums = strokes.map((e: any) => e.numInPage as number);
  await PluginFileAPI.deleteElements(filePath, page, originalNums);

  // 8. Update symbol table.
  await upsertSymbol(filePath, {id, defPage: page, refs: []});

  // 9. Reload so thickened strokes render.
  await PluginCommAPI.reloadFile();

  const notice = skipped > 0 ? ` (${skipped} non-stroke element(s) ignored)` : '';
  console.log(`${LOG} defineAction: defined id=${id} page=${page}`);
  return `Symbol defined.${notice}`;
}
