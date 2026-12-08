// Builds note states by driving the plugin's own actions against the fake
// world — the same code paths the user triggers on the tablet.
import {world} from '../fakes/snPluginLib';
import {defineAction} from '../../src/logic/defineAction';
import {useSymbolAction} from '../../src/logic/useSymbolAction';
import {getOrCreateTable} from '../../src/logic/symbolTable';
import {getPickerState, selectSymbol} from '../../src/logic/pickerBridge';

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

// Press Insert Reference on `page` and pick `symbolId` in the picker.
export async function insertReference(page: number, symbolId: string): Promise<void> {
  world.currentPage = page;
  const done = useSymbolAction(world.currentFile, page);
  for (let i = 0; i < 50 && getPickerState().mode !== 'picker'; i++) await Promise.resolve();
  if (getPickerState().mode !== 'picker') throw new Error('picker did not open');
  selectSymbol(symbolId);
  const msg = await done;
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
