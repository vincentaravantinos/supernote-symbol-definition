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
// file APIs: getElements(page, notePath) — see SDK_DOC. Shared here since
// most logic/*.ts files need it; symbolTable.ts's getElementsTimeout is a
// distinct, timeout-guarded variant, not a duplicate of this one.
export function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// Read a page until `accept(elements)` holds, up to `tries` reads
// `delayMs` apart; returns the last read. B-084: a read right after a
// write + reload can report success with an empty page while the host is
// still reloading it — use this wherever just-written elements must be
// found again. Never for reads where "not there" is a valid answer.
export async function getElementsUntil(
  filePath: string,
  page: number,
  accept: (elements: any[]) => boolean,
  tries = 6,
  delayMs = 300,
): Promise<any> {
  let res: any;
  for (let i = 0; i < tries; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, delayMs));
    res = await getElements(filePath, page);
    if (res?.success && accept(res.result ?? [])) return res;
  }
  return res;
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

export interface CheckedSymbolElements {
  // false = the underlying getElements call itself failed — could not
  // check at all. Distinct from success:true with an empty elements
  // array, which means the call succeeded and genuinely found nothing
  // (B-052: these two were previously indistinguishable to callers).
  success: boolean;
  elements: TaggedElement[];
}

// Same as resolveSymbolElementsOnPage, but also reports whether the
// underlying read actually succeeded — most callers don't need this
// distinction (an API failure and "genuinely not found" are both
// harmless to treat as "nothing here" for them), but a caller deciding
// whether a definition is confirmed missing vs. merely unknown does.
export async function resolveSymbolElementsOnPageChecked(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<ParsedTag['kind']>,
): Promise<CheckedSymbolElements> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return {success: false, elements: []};
  const elements: any[] = res.result ?? [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (!kinds.includes(tag.kind)) continue;
    const belongsToSymbol =
      (tag.kind === 'def'        && tag.id === symbolId) ||
      (tag.kind === 'defm'       && tag.id === symbolId) ||
      (tag.kind === 'defmark'    && tag.id === symbolId) ||
      (tag.kind === 'defline'    && tag.id === symbolId) ||
      (tag.kind === 'defcontent' && tag.id === symbolId) ||
      (tag.kind === 'ref'        && tag.id === symbolId);
    if (belongsToSymbol) out.push({el, numInPage: el.numInPage as number, tag});
  }
  return {success: true, elements: out};
}

// Return all elements on a page that belong to a specific symbol (by id),
// filtered by tag kind ('def' | 'defm' | 'ref').
export async function resolveSymbolElementsOnPage(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<ParsedTag['kind']>,
): Promise<TaggedElement[]> {
  return (await resolveSymbolElementsOnPageChecked(filePath, page, symbolId, kinds)).elements;
}

// Return all reference strokes for a specific refId on a page — including
// its TD_REFPAD padding dot (B-072), since this is used to find "this
// reference instance's own ink" for Link controlTrailNums, which must
// cover the dot too.
export async function resolveRefInstanceOnPage(
  filePath: string,
  page: number,
  symbolId: string,
  refId: string,
  // waitForStrokes: the strokes were just inserted, so "none found" means
  // the read came too early (B-084/B-074) — retry via getElementsUntil.
  opts: {waitForStrokes?: boolean; delayMs?: number} = {},
): Promise<TaggedElement[]> {
  const isMine = (el: any) => {
    const tag = parseTag(el?.userData);
    return (tag.kind === 'ref' || tag.kind === 'refpad') && tag.id === symbolId && tag.refId === refId;
  };
  const res: any = opts.waitForStrokes
    ? await getElementsUntil(filePath, page, els => els.some(isMine), undefined, opts.delayMs)
    : await getElements(filePath, page);
  if (!res?.success) return [];
  const elements: any[] = res.result ?? [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (isMine(el)) {
      out.push({el, numInPage: el.numInPage as number, tag});
    }
  }
  return out;
}

// Return the stroke-link element (the underline) for a specific reference
// instance, found by its own TD_REFLINK tag — normally 0 or 1 elements.
export async function resolveRefLinkOnPage(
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
    if (tag.kind === 'reflink' && tag.id === symbolId && tag.refId === refId) {
      out.push({el, numInPage: el.numInPage as number, tag});
    }
  }
  return out;
}

// Return just the stroke elements covered by one specific reflink
// instance's own controlTrailNums (B-042) — used where several
// copy-pasted, not-yet-disambiguated duplicates share one refId and
// `resolveRefInstanceOnPage` would otherwise return every copy's
// strokes at once instead of a single representative instance's.
export async function resolveReflinkInstanceStrokes(
  filePath: string,
  page: number,
  reflinkNumInPage: number,
): Promise<TaggedElement[]> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return [];
  const elements: any[] = res.result ?? [];
  const linkEl = elements.find(el => el.numInPage === reflinkNumInPage);
  const controlNums: number[] | undefined = linkEl?.link?.controlTrailNums;
  if (!controlNums) return [];
  const out: TaggedElement[] = [];
  for (const el of elements) {
    if (!controlNums.includes(el.numInPage)) continue;
    out.push({el, numInPage: el.numInPage as number, tag: parseTag(el?.userData)});
  }
  return out;
}

// Delete any TD_HL elements on the given page. Called before every operation
// that touches a definition page to sweep transient highlights.
export async function sweepHLOnPage(filePath: string, page: number): Promise<void> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return;
  const elements: any[] = res.result ?? [];
  const hlNums = elements
    .filter(el => parseTag(el?.userData).kind === 'hl')
    .map(el => el.numInPage as number);
  if (hlNums.length > 0) {
    await PluginFileAPI.deleteElements(filePath, page, hlNums);
  }
}
