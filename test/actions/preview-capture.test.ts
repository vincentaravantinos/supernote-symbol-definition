// B-090 / REQ-020: a term's preview is drawn from exactly the term's own
// strokes — never the ≝ marker, never missing a stroke.
// Reference: the strokes the test itself wrote / the term's own tagged
// strokes as stored after the action — not the capture's own rectangle maths.
import {freshWorld, defineTerm, writeInk, termElements, insertReference, eraseTerm, referenceStrokes} from '../helpers/scenario';
import {renameAction} from '../../src/logic/renameAction';
import {recoverOrphanAction} from '../../src/logic/recoverOrphanAction';
import {handleRepairButton} from '../../src/index';
import {getPickerState, dismissMessage} from '../../src/logic/pickerBridge';
import {getOrCreateTable} from '../../src/logic/symbolTable';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

jest.setTimeout(20000);

async function previewOf(id: string) {
  return (await getOrCreateTable(world.currentFile)).symbols.find(s => s.id === id)?.previewPath;
}

const kind = (e: any) => parseTag(e.userData).kind;
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const ownInk = (page: number, id: string) =>
  termElements(page, id).filter(e => ['def', 'defm'].includes(kind(e))).map(e => e.numInPage);

async function expectPreviewOf(id: string, nums: number[]) {
  const path = await previewOf(id);
  expect(path).toBeTruthy();
  expect(sorted(world.previewSelections.get(path!) ?? [])).toEqual(sorted(nums));
}

// Erase the term's ink and underline by hand, leaving only the ≝.
function eraseAllButMarker(page: number, id: string): any {
  const els = termElements(page, id);
  const gone = els.filter(e => kind(e) !== 'defmark').map(e => e.numInPage);
  world.note().pages[page] = world.note().pages[page].filter((e: any) => !gone.includes(e.numInPage));
  return els.find(e => kind(e) === 'defmark');
}

describe('erase-first redefine', () => {
  let id: string;
  let marker: any;
  beforeEach(async () => {
    freshWorld();
    id = await defineTerm(1);
    marker = eraseAllButMarker(1, id);
    world.currentPage = 1;
  });

  test('preview is the new ink only — no ≝, no stroke missing', async () => {
    const ink = [writeInk(1, 3000, 3000), writeInk(1, 3300, 3100)];
    world.lasso = [marker, ...ink]; // the user's own lasso: new ink + ≝
    expect(await renameAction(world.currentFile, 1, id, ink)).toBeNull();
    expect(ownInk(1, id)).toHaveLength(2);
    await expectPreviewOf(id, ownInk(1, id));
  });

  test('new ink written into the ≝ → preview of the new ink (the ≝ moves clear of it)', async () => {
    // Reaches right into the marker, which sits just right of the old ink.
    const ink = [world.addStroke(1, [{x: 3000, y: 2600}, {x: 3600, y: 3600}])];
    world.lasso = [marker, ...ink];
    expect(await renameAction(world.currentFile, 1, id, ink)).toBeNull();
    await expectPreviewOf(id, ownInk(1, id));
  });
});

test('extend redefine (old ink kept, new ink on its left) → preview of all of it', async () => {
  freshWorld();
  const id = await defineTerm(1);
  world.currentPage = 1;
  const old = termElements(1, id).filter(e => ['def', 'defm'].includes(kind(e)));
  const ink = writeInk(1, 3000, 4400); // larger EMR y = further left on screen
  world.lasso = [...old, ink];
  expect(await renameAction(world.currentFile, 1, id, [...old, ink])).toBeNull();
  expect(ownInk(1, id)).toHaveLength(2);
  await expectPreviewOf(id, ownInk(1, id));
});

test('redefine from another page → preview of the new ink as written there', async () => {
  freshWorld();
  const id = await defineTerm(1);
  world.currentPage = 2;
  const ink = [writeInk(2, 6000, 6000)];
  world.lasso = [...ink];
  expect(await renameAction(world.currentFile, 2, id, ink)).toBeNull();
  await expectPreviewOf(id, ink.map(e => e.numInPage));
});

test('Repair terms re-captures from exactly the term\'s own strokes', async () => {
  freshWorld();
  const id = await defineTerm(2);
  const old = (await previewOf(id))!;
  world.files.delete(old);
  world.previewSelections.clear();
  world.currentPage = 0;
  const done = handleRepairButton();
  const end = Date.now() + 8000;
  while (getPickerState().mode !== 'message' && Date.now() < end) await new Promise(r => setTimeout(r, 5));
  dismissMessage();
  await done;
  expect(sorted(world.previewSelections.get(old)!)).toEqual(sorted(ownInk(2, id)));
});

test('recovering an orphaned term captures exactly its new strokes', async () => {
  freshWorld();
  const id = await defineTerm(0);
  await insertReference(1, id);
  // The user had moved the reference away from the page centre, where the
  // recovered term is placed.
  for (const e of referenceStrokes(1, id)) {
    e.stroke.points._data = e.stroke.points._data.map((q: any) => ({x: q.x + 4000, y: q.y}));
  }
  eraseTerm(0, id);
  world.currentPage = 1;
  expect(await recoverOrphanAction(world.currentFile, 1, id, referenceStrokes(1, id))).toBeNull();
  await expectPreviewOf(id, ownInk(1, id));
});
