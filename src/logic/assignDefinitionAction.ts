import {PluginFileAPI, PluginCommAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {PageSize} from '../model/types';
import {buildDefContentTag} from '../utils/tags';
import {serializeStroke, buildStroke} from '../utils/elementSerializer';
import {getOrCreateTable} from './symbolTable';
import {resolveSymbolElementsOnPage} from './resolve';

// Assigns (or, with an empty contentStrokes, unassigns — REQ-116) definition
// content for an already-existing symbol (CR-025). contentStrokes must
// already be filtered by the caller (index.ts) to exactly the strokes that
// should become the new content — fresh ink and/or the symbol's own
// previously-assigned content the user re-selected (REQ-115); the symbol's
// own name ink is never included (REQ-105) — the caller uses that same
// filtered set to decide the REQ-112/REQ-116 refuse-vs-confirm branch
// before ever calling this.
//
// Unlike disambiguateDuplicateRef's in-place retag (safe because it
// operates on elements freshly read via getElements), this must NOT
// modifyElements the raw lasso selection directly — SDK_DOC.md: a lassoed
// element's numInPage isn't guaranteed to match its getElements identity,
// so modifyElements([lassoedElement]) can target the wrong slot and
// silently fail to persist while still reporting success. Mirrors
// defineAction's proven pattern instead: serialize the lasso strokes'
// geometry, build fresh tagged copies at the same position (no
// repositioning needed, hence the zero delta — unlike renameAction),
// insert them, then delete the originals by their lasso numInPage (safe
// for undragged ink, same as defineAction already relies on).
export async function assignDefinitionAction(
  filePath: string,
  page: number,
  symbolId: string,
  contentStrokes: any[],
): Promise<string | null> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Symbol not found — it may have been deleted.';

  const oldContent = await resolveSymbolElementsOnPage(filePath, page, symbolId, ['defcontent']);

  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  // Serialize before any mutations.
  const serialized = await Promise.all(contentStrokes.map(serializeStroke));
  const validStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  if (contentStrokes.length > 0 && validStrokes.length === 0) return 'Failed to read stroke data.';

  // Dismiss lasso and save before file-level mutations.
  await PluginCommAPI.setLassoBoxState(2);
  await PluginNoteAPI.saveCurrentNote();

  const newEls: any[] = [];
  for (const s of validStrokes) {
    const el = await buildStroke(s, page, buildDefContentTag(symbolId), {x: 0, y: 0}, pageSize);
    if (el) newEls.push(el);
  }
  if (validStrokes.length > 0 && newEls.length === 0) return 'Failed to build definition content strokes.';

  if (newEls.length > 0) {
    // Insert new before delete (crash-safe ordering, same as defineAction).
    const insRes: any = await PluginFileAPI.insertElements(filePath, page, newEls);
    if (!insRes?.success) {
      console.error(`${LOG} assignDefinitionAction: insertElements failed`, insRes);
      return 'Failed to insert definition content strokes.';
    }
  }

  // REQ-106/REQ-116: old content strokes not reselected into the new
  // content (whether reassigning with different ink, or unassigning
  // entirely) stop being definition content, but the user's own ink is
  // never deleted for that alone — only its tag is stripped, matching
  // disambiguateDuplicateRef's proven in-place modifyElements retag.
  const keptOldNums = new Set(contentStrokes.map(el => el.numInPage as number));
  const discardedOldContent = oldContent.filter(t => !keptOldNums.has(t.numInPage));
  if (discardedOldContent.length > 0) {
    for (const t of discardedOldContent) t.el.userData = '';
    const retagRes: any = await PluginFileAPI.modifyElements(filePath, page, discardedOldContent.map(t => t.el));
    if (!retagRes?.success) {
      console.error(`${LOG} assignDefinitionAction: modifyElements (untag old content) failed`, retagRes);
      return 'Failed to update definition content strokes.';
    }
  }

  // The raw lasso originals just rebuilt as freshly tagged copies (newEls)
  // are deleted now that their copies exist — the ink survives via the copy.
  if (contentStrokes.length > 0) {
    await PluginFileAPI.deleteElements(filePath, page, contentStrokes.map(el => el.numInPage as number));
  }

  await PluginCommAPI.reloadFile();

  console.log(`${LOG} assignDefinitionAction: id=${symbolId} page=${page} newStrokes=${newEls.length} unassign=${newEls.length === 0}`);
  return null;
}
