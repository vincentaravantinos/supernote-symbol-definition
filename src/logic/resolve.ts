import {PluginFileAPI} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {ParsedTag} from '../model/types';
import {parseTag} from '../utils/tags';

export interface TaggedElement {
  el: any;
  numInPage: number;
  tag: ParsedTag;
}

// Note: PluginFileAPI.getElements has reversed argument order vs. all other
// file APIs: getElements(page, notePath) — see SDK_DOC.
function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// Return all elements on a page whose userData matches a given tag kind.
export async function resolveTaggedOnPage(
  filePath: string,
  page: number,
  kind: ParsedTag['kind'],
): Promise<TaggedElement[]> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return [];
  const elements: any[] = res.result ?? [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind === kind) {
      out.push({el, numInPage: el.numInPage as number, tag});
    }
  }
  return out;
}

// Return all elements on a page that belong to a specific symbol (by id),
// filtered by tag kind ('def' | 'defm' | 'ref').
export async function resolveSymbolElementsOnPage(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<ParsedTag['kind']>,
): Promise<TaggedElement[]> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return [];
  const elements: any[] = res.result ?? [];
  const allTags = elements.map(el => {
    const t = parseTag(el?.userData);
    return t.kind === 'unknown' ? `(raw:${el?.userData ?? 'nil'})` : `${t.kind}:${(t as any).id ?? '?'}`;
  }).join(', ');
  console.log(`${LOG} [DIAG-C] resolveSymbolEls(${symbolId} page=${page}): ${elements.length} els, tags=[${allTags}]`);
  const out: TaggedElement[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (!kinds.includes(tag.kind)) continue;
    const belongsToSymbol =
      (tag.kind === 'def'  && tag.id === symbolId) ||
      (tag.kind === 'defm' && tag.id === symbolId) ||
      (tag.kind === 'ref'  && tag.id === symbolId);
    if (belongsToSymbol) out.push({el, numInPage: el.numInPage as number, tag});
  }
  return out;
}

// Return all reference strokes for a specific refId on a page.
export async function resolveRefInstanceOnPage(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
): Promise<TaggedElement[]> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return [];
  const elements: any[] = res.result ?? [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind === 'ref' && tag.id === symbolId && tag.refId === refId) {
      out.push({el, numInPage: el.numInPage as number, tag});
    }
  }
  return out;
}

// Delete any SD_HL elements on the given page. Called before every operation
// that touches a definition page to sweep transient highlights.
export async function sweepHLOnPage(filePath: string, page: number): Promise<void> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return;
  const elements: any[] = res.result ?? [];
  const allTags = elements.map(el => parseTag(el?.userData).kind).join(',');
  console.log(`${LOG} [DIAG-A] sweepHL getElements(page=${page}): ${elements.length} els, kinds=[${allTags}]`);
  const hlNums = elements
    .filter(el => parseTag(el?.userData).kind === 'hl')
    .map(el => el.numInPage as number);
  if (hlNums.length > 0) {
    await PluginFileAPI.deleteElements(filePath, page, hlNums);
    console.log(`${LOG} [DIAG-B] sweepHL: deleted ${hlNums.length} SD_HL on page=${page}`);
  }
}
