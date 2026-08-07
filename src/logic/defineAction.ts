import {PluginFileAPI, PluginCommAPI, PluginNoteAPI, PointUtils} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {buildDefTag, buildDefmTag, parseTag} from '../utils/tags';
import {
  serializeStroke, buildStroke, strokesBoundingBoxEMR, buildDefMarkEl, buildDefLineEl,
  emrBboxToScreenRect, getPageSizeOrDefault, capturePreviewPng,
} from '../utils/elementSerializer';
import {upsertSymbol} from './symbolTable';
import {invalidatePage} from './refRectCache';

function makeSymbolId(): string {
  return 'sym_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export async function defineAction(
  filePath: string,
  page: number,
  elements: any[],
): Promise<string | null> {
  // Only process truly untagged strokes; skip plugin-managed carriers (table, hl).
  const strokes = elements.filter(
    e => e?.type === ELEMENT_TYPES.STROKE && parseTag(e?.userData).kind === 'unknown',
  );
  const skipped = elements.length - strokes.length;
  if (strokes.length === 0) return 'No strokes in selection — please lasso handwriting.';
  // REQ-141: a mixed selection is refused outright, not silently reduced
  // to just the strokes.
  if (skipped > 0) return `Lasso only handwriting to define a term — ${skipped} non-stroke element(s) were also selected.`;

  const id = makeSymbolId();

  const pageSize = await getPageSizeOrDefault(filePath, page);

  // 2. Serialize strokes before any mutations.
  const serialized = await Promise.all(strokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (validStrokes.length === 0) return 'Failed to read stroke data.';

  // 3. Capture lasso preview PNG while the lasso is still active.
  const previewPath = await capturePreviewPng('defineAction', id);

  // 5. Dismiss lasso and save before file-level mutations.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  // 6. Build tagged copies at natural thickness (anchor = first stroke, members = rest).
  const newEls: any[] = [];
  for (let i = 0; i < validStrokes.length; i++) {
    const userData = i === 0 ? buildDefTag(id) : buildDefmTag(id);
    const el = await buildStroke(validStrokes[i], page, userData, {x: 0, y: 0}, pageSize);
    if (el) newEls.push(el);
  }
  if (newEls.length === 0) return 'Failed to build replacement strokes.';

  // 6b. Build ≝ marker and batch it into the same insertElements call.
  const pageMaxX  = PointUtils.getRealMaxX(pageSize);
  const pageMaxY  = PointUtils.getRealMaxY(pageSize);
  const emrBbox   = strokesBoundingBoxEMR(validStrokes, pageSize);
  const screenRect = emrBbox
    ? emrBboxToScreenRect(emrBbox, pageSize, pageMaxX, pageMaxY, 0)
    : null;
  const markEl = screenRect ? await buildDefMarkEl(id, screenRect, page, pageSize) : null;
  if (markEl) newEls.push(markEl);

  // 6c. Build the definition's underline (F-011) and batch it in too.
  const lineEl = screenRect ? await buildDefLineEl(id, screenRect, page, pageSize) : null;
  if (lineEl) newEls.push(lineEl);

  // 7. Insert new before delete (crash-safe ordering).
  const insRes: any = await PluginFileAPI.insertElements(filePath, page, newEls);
  if (!insRes?.success) {
    console.error(`${LOG} defineAction: insertElements failed`, insRes);
    return 'Failed to insert term strokes.';
  }

  const originalNums = strokes.map((e: any) => e.numInPage as number);
  await PluginFileAPI.deleteElements(filePath, page, originalNums);

  // B-054: the new def/marker ink just written must be visible to
  // hitTestDef immediately, not only after this page's cache happens to
  // be invalidated for an unrelated reason.
  invalidatePage(page);

  await upsertSymbol(filePath, {id, defPage: page, refs: [], previewPath});

  // 10. Reload so thickened strokes render.
  await PluginCommAPI.reloadFile();

  // [B-027] correlates with the parked native-crash investigation — a
  // crash recurring shortly after this line narrows the trigger to this
  // action's write tail (reloadFile above).
  console.log(`${LOG} defineAction: [B-027] defined id=${id} page=${page} preview=${!!previewPath}`);
  return null;
}
