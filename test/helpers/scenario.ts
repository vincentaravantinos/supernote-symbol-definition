// Builds note states by driving the plugin's own actions against the fake
// world — the same code paths the user triggers on the tablet.
import {world} from '../fakes/snPluginLib';
import {defineAction} from '../../src/logic/defineAction';
import {insertReferenceAction} from '../../src/logic/useSymbolAction';
import {getOrCreateTable} from '../../src/logic/symbolTable';

export function freshWorld(pages = 4): void {
  world.reset();
  (global as any).__resetStorage();
  world.note(undefined, pages);
}

// A short handwritten "word" at (x,y) in page EMR units.
export function writeInk(page: number, x: number, y: number): any {
  return world.addStroke(page, [{x, y}, {x: x + 200, y: y + 600}, {x: x + 100, y: y + 1200}]);
}

// Lasso the ink and press (Re)Define Term. Returns the new term's id.
export async function defineTerm(page: number, x = 3000, y = 3000): Promise<string> {
  const before = new Set((await getOrCreateTable(world.currentFile)).symbols.map(s => s.id));
  const ink = writeInk(page, x, y);
  world.currentPage = page;
  const msg = await defineAction(world.currentFile, page, [ink]);
  if (msg) throw new Error(`define refused: ${msg}`);
  const after = (await getOrCreateTable(world.currentFile)).symbols.map(s => s.id);
  const id = after.find(i => !before.has(i));
  if (!id) throw new Error('define produced no term');
  return id;
}

// Press Terms on `page` and pick `symbolId` in the picker (the insertion
// itself; the picker flow is covered in terms-button.test.ts).
export async function insertReference(page: number, symbolId: string): Promise<void> {
  world.currentPage = page;
  const msg = await insertReferenceAction(world.currentFile, page, await getOrCreateTable(world.currentFile), symbolId);
  if (msg) throw new Error(`insert refused: ${msg}`);
}

// The term's own ink as stored (def, defm, ≝ marker, underline…).
export function termElements(page: number, symbolId: string): any[] {
  const {parseTag} = require('../../src/utils/tags');
  return world.note().pages[page].filter((e: any) => {
    const t = parseTag(e.userData);
    return ['def', 'defm', 'defmark', 'defline'].includes(t.kind) && t.id === symbolId;
  });
}

// Erase the term's own ink by hand, orphaning its references.
export function eraseTerm(page: number, symbolId: string): void {
  const nums = termElements(page, symbolId).map((e: any) => e.numInPage);
  world.note().pages[page] = world.note().pages[page].filter((e: any) => !nums.includes(e.numInPage));
}

// Copy-paste the term's own ink onto another page (same identity).
export function copyPasteTerm(fromPage: number, toPage: number, symbolId: string): void {
  const {PluginFileAPI} = require('../fakes/snPluginLib');
  PluginFileAPI.insertElements(world.currentFile, toPage, termElements(fromPage, symbolId));
}

// A reference's own strokes on a page — what the user lassoes to recover
// an orphaned term from that reference.
export function referenceStrokes(page: number, symbolId: string): any[] {
  const {parseTag} = require('../../src/utils/tags');
  return world.note().pages[page].filter((e: any) => {
    const t = parseTag(e.userData);
    return t.kind === 'ref' && t.id === symbolId;
  });
}

// The term's links on a page: [{refId, destPage}].
export function termLinks(page: number, symbolId: string): Array<{refId: string; destPage: number}> {
  const {parseTag} = require('../../src/utils/tags');
  return world.note().pages[page]
    .map((e: any) => ({e, t: parseTag(e.userData)}))
    .filter(({t}: any) => t.kind === 'reflink' && t.id === symbolId)
    .map(({e, t}: any) => ({refId: t.refId, destPage: e.link.destPage}));
}

// CR-058: the invariant every link-writing path must leave behind — each
// reference (its strokes, grouped by id+refId) has exactly one link, on
// exactly its strokes, to its term's current page.
export async function expectEveryReferenceLinked(): Promise<void> {
  const {parseTag} = require('../../src/utils/tags');
  const table = await getOrCreateTable(world.currentFile);
  const problems: string[] = [];
  world.note().pages.forEach((els: any[], page: number) => {
    const groups = new Map<string, number[]>();
    for (const e of els) {
      const t = parseTag(e.userData);
      if ((t.kind === 'ref' || t.kind === 'refpad') && table.symbols.some(s => s.id === t.id)) {
        const k = `${t.id}:${t.refId}`;
        groups.set(k, [...(groups.get(k) ?? []), e.numInPage]);
      }
    }
    for (const [k, nums] of groups) {
      const [id, refId] = k.split(':');
      const links = els.filter((e: any) => { const t = parseTag(e.userData); return t.kind === 'reflink' && t.id === id && t.refId === refId; });
      const defPage = table.symbols.find(s => s.id === id)!.defPage;
      if (links.length !== 1) { problems.push(`page ${page} ${k}: ${links.length} links`); continue; }
      const covered = [...links[0].link.controlTrailNums].sort((a: number, b: number) => a - b);
      if (JSON.stringify(covered) !== JSON.stringify([...nums].sort((a, b) => a - b))) problems.push(`page ${page} ${k}: link on wrong strokes`);
      if (links[0].link.destPage !== defPage) problems.push(`page ${page} ${k}: link to ${links[0].link.destPage}, term on ${defPage}`);
    }
  });
  // …and no reference has vanished: every one the term records still has
  // its strokes on its page (otherwise the checks above pass vacuously).
  for (const sym of table.symbols) {
    for (const ref of sym.refs) {
      const has = world.note().pages[ref.page]?.some((e: any) => { const t = parseTag(e.userData); return t.kind === 'ref' && t.id === sym.id && t.refId === ref.refId; });
      if (!has) problems.push(`page ${ref.page} ${sym.id}:${ref.refId}: reference vanished`);
    }
  }
  expect(problems).toEqual([]);
}

// Copy-paste a reference (strokes + its link) onto another page, as the
// device's own copy/paste does: same tags, link re-pointed at the copies.
export function copyPasteReference(fromPage: number, toPage: number, symbolId: string): void {
  const {parseTag} = require('../../src/utils/tags');
  const {insert} = require('../fakes/snPluginLib');
  const els = world.note().pages[fromPage];
  const strokes = els.filter((e: any) => { const t = parseTag(e.userData); return (t.kind === 'ref' || t.kind === 'refpad') && t.id === symbolId; });
  const refId = parseTag(strokes[0].userData).refId;
  const link = els.find((e: any) => { const t = parseTag(e.userData); return t.kind === 'reflink' && t.id === symbolId && t.refId === refId; });
  const copies = insert(world.currentFile, toPage, strokes.filter((e: any) => parseTag(e.userData).refId === refId));
  insert(world.currentFile, toPage, [{...link, link: {...link.link, page: toPage, controlTrailNums: copies.map((c: any) => c.numInPage)}}]);
}

// Move a term's own ink (and marker/underline) to another page by hand.
export function moveTermByHand(fromPage: number, toPage: number, symbolId: string): void {
  const {insert} = require('../fakes/snPluginLib');
  const els = termElements(fromPage, symbolId);
  insert(world.currentFile, toPage, els);
  const nums = els.map((e: any) => e.numInPage);
  world.note().pages[fromPage] = world.note().pages[fromPage].filter((e: any) => !nums.includes(e.numInPage));
}
