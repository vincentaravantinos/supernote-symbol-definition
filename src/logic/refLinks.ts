// CR-058: the one place that writes reference links. Every path that
// (re)writes a reference's strokes calls linkReferences afterwards; the
// tablet's known quirks are handled here once:
//  - an insert right after a delete can land nothing unless the note is
//    saved in between (B-079) — so: save before writing and after deleting;
//  - links written to another page than the one shown stay invisible until
//    the note is reopened — so: save after inserting them too;
//  - one bad link fails a whole batch (502, B-085) — one link per call;
//  - a read right after a write can come back empty (B-084/B-074);
//  - a stroke belongs to one link only (513, B-079): old links go first;
//  - a delete can report success without landing (B-079);
//  - a write's reported success can't be trusted — so the result is
//    verified by reading back, and retried once.
// Structure check: test/structure/ref-links.test.ts.
import {PluginFileAPI, PluginNoteAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {parseTag} from '../utils/tags';
import {buildStrokeLinkEl} from '../utils/strokeLink';
import {getElementsUntil} from './resolve';

export interface RefLinkTarget {
  symbolId: string;
  refId: string;
  destPage: number;   // the term's page — where tapping the reference goes
}

const isLink = (el: any) => el?.type === ELEMENT_TYPES.LINK;

function strokesOf(els: any[], t: RefLinkTarget): number[] {
  return els.filter(el => {
    if (el?.type !== ELEMENT_TYPES.STROKE) return false;
    const g: any = parseTag(el?.userData);
    return (g.kind === 'ref' || g.kind === 'refpad') && g.id === t.symbolId && g.refId === t.refId;
  }).map(el => el.numInPage as number);
}

function taggedFor(el: any, t: RefLinkTarget): boolean {
  const g: any = parseTag(el?.userData);
  return g.kind === 'reflink' && g.id === t.symbolId && g.refId === t.refId;
}

const sameSet = (a: number[], b: number[]) =>
  a.length === b.length && [...a].sort((x, y) => x - y).every((n, i) => n === [...b].sort((x, y) => x - y)[i]);

// Exactly one link for this reference, on exactly its strokes, to destPage.
function isLinked(els: any[], t: RefLinkTarget): boolean {
  const nums = strokesOf(els, t);
  const links = els.filter(el => isLink(el) && (taggedFor(el, t) || (el.link?.controlTrailNums ?? []).some((n: number) => nums.includes(n))));
  return links.length === 1 && taggedFor(links[0], t) && links[0].link?.destPage === t.destPage
    && sameSet(links[0].link?.controlTrailNums ?? [], nums);
}

async function readPage(filePath: string, page: number, targets: RefLinkTarget[]): Promise<any[] | null> {
  const res: any = await getElementsUntil(filePath, page, els => targets.every(t => strokesOf(els, t).length > 0));
  return res?.success ? (res.result ?? []) : null;
}

// One round: returns the targets still not linked afterwards.
async function linkRound(filePath: string, page: number, targets: RefLinkTarget[]): Promise<RefLinkTarget[]> {
  await PluginNoteAPI.saveCurrentNote();
  let els = await readPage(filePath, page, targets);
  if (!els) return targets;
  const todo = targets.filter(t => !isLinked(els!, t) && strokesOf(els!, t).length > 0);
  if (todo.length === 0) return targets.filter(t => strokesOf(els!, t).length === 0);

  // Old links on these strokes, or tagged for these references, go first.
  const staleOf = (all: any[]) => all.filter(el => isLink(el) && todo.some(t =>
    taggedFor(el, t) || (el.link?.controlTrailNums ?? []).some((n: number) => strokesOf(all, t).includes(n))))
    .map(el => el.numInPage as number);
  for (let attempt = 0; attempt < 2; attempt++) {
    const stale = staleOf(els);
    if (stale.length === 0) break;
    await PluginFileAPI.deleteElements(filePath, page, stale);
    await PluginNoteAPI.saveCurrentNote();
    els = await readPage(filePath, page, todo);
    if (!els) return targets;
  }

  const linkEls: any[] = [];
  for (const t of todo) {
    const el = await buildStrokeLinkEl(filePath, page, t.destPage, strokesOf(els, t), t.symbolId, t.refId);
    if (el) linkEls.push(el);
  }
  // One link per call: a refused link fails its whole batch (502), so one
  // bad reference must not take the others down with it.
  for (const el of linkEls) {
    const res: any = await PluginFileAPI.insertElements(filePath, page, [el]);
    if (!res?.success) console.warn(`${LOG} linkReferences: link insert refused page=${page} ref=${(parseTag(el?.userData) as any).refId} nums=${JSON.stringify(el.link?.controlTrailNums)}`, res);
  }
  // Without this save, links written to a page other than the one shown
  // stay invisible until the note is reopened (on-device 2026-12-09).
  await PluginNoteAPI.saveCurrentNote();
  const after = await readPage(filePath, page, todo);
  return after ? todo.filter(t => !isLinked(after, t)) : todo;
}

// Gives each target reference on `page` exactly one link, on its strokes,
// to its term's page. Returns the references it couldn't link (logged).
export async function linkReferences(filePath: string, page: number, targets: RefLinkTarget[]): Promise<RefLinkTarget[]> {
  if (targets.length === 0) return [];
  let failed = await linkRound(filePath, page, targets);
  if (failed.length > 0) failed = await linkRound(filePath, page, failed);
  if (failed.length > 0) {
    console.error(`${LOG} linkReferences: could not link page=${page} refs=${failed.map(t => t.refId).join(',')} — Repair terms will retry`);
  }
  return failed;
}

// REQ-162: every reference on `page` (strokes grouped by term + reference)
// that isn't properly linked to its term's page.
export function unlinkedReferences(els: any[], defPageOf: (symbolId: string) => number | undefined): RefLinkTarget[] {
  const seen = new Map<string, RefLinkTarget>();
  for (const el of els) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const g: any = parseTag(el?.userData);
    if (g.kind !== 'ref' && g.kind !== 'refpad') continue;
    const destPage = defPageOf(g.id);
    if (destPage === undefined) continue; // orphaned: nothing to link to
    seen.set(`${g.id}:${g.refId}`, {symbolId: g.id, refId: g.refId, destPage});
  }
  return [...seen.values()].filter(t => !isLinked(els, t));
}
