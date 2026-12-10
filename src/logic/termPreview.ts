import {parseTag} from '../utils/tags';
import {getPageSizeOrDefault, captureLassoPreview} from '../utils/elementSerializer';
import {getElements, getElementsUntil} from './resolve';

// B-090: captures a term's preview from its own ink strokes as they lie on
// its page — shared by redefine (after the rewrite, when the ≝ already sits
// clear of the new ink), recover and Repair terms. The page must be the one
// shown (lassoElements works on the shown page only).
//   justWritten: how many of the term's strokes were just written — re-read
//   until they show up (B-084). 0 = a plain read, where "none" is an answer.
export async function captureTermPreview(
  filePath: string,
  page: number,
  symbolId: string,
  callerLabel: string,
  justWritten = 0,
): Promise<string | undefined> {
  const isOwnInk = (el: any) => {
    const t = parseTag(el?.userData);
    return (t.kind === 'def' || t.kind === 'defm') && t.id === symbolId;
  };
  const res: any = justWritten > 0
    ? await getElementsUntil(filePath, page, els => els.filter(isOwnInk).length >= justWritten)
    : await getElements(filePath, page);
  const own = (res?.success ? res.result ?? [] : []).filter(isOwnInk);
  if (own.length === 0) return undefined;
  const pageSize = await getPageSizeOrDefault(filePath, page);
  return captureLassoPreview(own, pageSize, symbolId, callerLabel, true);
}
