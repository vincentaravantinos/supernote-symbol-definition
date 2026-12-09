// CR-058: every path that writes a reference's link leaves every reference
// with exactly one link, on its own strokes, to its term's page — with the
// tablet's known quirks injected (empty read B-084, delete that doesn't
// land B-079; 502 after an unsaved delete B-085 and one link per stroke
// B-079 are always on in the fake).
import {freshWorld, defineTerm, insertReference, writeInk, termElements, eraseTerm, referenceStrokes,
  copyPasteReference, moveTermByHand, expectEveryReferenceLinked} from '../helpers/scenario';
import {handleTermOperationsButton, handleRepairButton} from '../../src/index';
import {getPickerState, chooseOperation, dismissMessage} from '../../src/logic/pickerBridge';
import {recoverOrphanAction} from '../../src/logic/recoverOrphanAction';
import {ensureHealthy} from '../../src/logic/symbolTable';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

// Real time, not event-loop turns: the plugin waits ~300 ms between
// re-reads after an empty read.
async function until(pred: () => boolean, ms = 8000) {
  const end = Date.now() + ms;
  while (!pred() && Date.now() < end) await new Promise(r => setTimeout(r, 5));
}
jest.setTimeout(20000);

const FAULTS: Record<string, () => void> = {
  'no fault': () => {},
  'an empty read': () => { world.emptyNextReads = 1; },
  'a delete that does not land': () => { world.dropNextDeletes = 1; },
};

let id: string;
beforeEach(async () => {
  freshWorld();
  id = await defineTerm(0);
  await insertReference(0, id);   // a reference on the term's own page
  await insertReference(1, id);   // …and on another page
  await insertReference(1, id);
});

async function redefine() {
  world.currentPage = 0;
  const marker = termElements(0, id).filter((e: any) => parseTag(e.userData).kind === 'defmark');
  world.lasso = [...marker, writeInk(0, 3000, 7000)];
  const done = handleTermOperationsButton();
  await until(() => ['choice', 'message'].includes(getPickerState().mode));
  if (getPickerState().mode === 'choice') chooseOperation('redefine');
  await until(() => getPickerState().mode === 'message' || getPickerState().mode === 'idle');
  if (getPickerState().mode === 'message') dismissMessage();
  await done;
}

async function pressRepair() {
  const done = handleRepairButton();
  await until(() => getPickerState().mode === 'message');
  dismissMessage();
  await done;
}

describe.each(Object.keys(FAULTS))('with %s', fault => {
  test('insert a reference', async () => {
    FAULTS[fault]();
    await insertReference(2, id);
    await expectEveryReferenceLinked();
  });

  test('redefine the term (references on its page and another)', async () => {
    FAULTS[fault]();
    await redefine();
    await expectEveryReferenceLinked();
  });

  test('recover the term from an orphaned reference', async () => {
    eraseTerm(0, id);
    world.currentPage = 1;
    FAULTS[fault]();
    expect(await recoverOrphanAction(world.currentFile, 1, id, referenceStrokes(1, id).slice(0, 1))).toBeNull();
    await expectEveryReferenceLinked();
  });

  test('a copy-pasted reference gets its own link', async () => {
    copyPasteReference(0, 2, id);
    FAULTS[fault]();
    await ensureHealthy(world.currentFile, {forceFullScan: true});
    await expectEveryReferenceLinked();
  });

  test('the term moved by hand: links follow it', async () => {
    moveTermByHand(0, 2, id);
    FAULTS[fault]();
    await ensureHealthy(world.currentFile, {forceFullScan: true});
    await expectEveryReferenceLinked();
  });

  test('Repair terms gives a lost link back (REQ-162)', async () => {
    world.note().pages[1] = world.note().pages[1].filter((e: any) => parseTag(e.userData).kind !== 'reflink');
    FAULTS[fault]();
    await pressRepair();
    await expectEveryReferenceLinked();
  });
});

// B-085: one link the tablet refuses (here: a reference off the page) must
// not stop the others on the same page from being linked.
test('one refused link does not block the others', async () => {
  const {linkReferences} = require('../../src/logic/refLinks');
  const refIds = [...new Set(referenceStrokes(1, id).map((e: any) => (parseTag(e.userData) as any).refId))];
  for (const e of world.note().pages[1]) {
    const t: any = parseTag(e.userData);
    if ((t.kind === 'ref' || t.kind === 'refpad') && t.refId === refIds[0]) e.stroke.points._data = e.stroke.points._data.map((q: any) => ({...q, y: q.y - 20000}));
  }
  world.note().pages[1] = world.note().pages[1].filter((e: any) => parseTag(e.userData).kind !== 'reflink');
  const failed = await linkReferences(world.currentFile, 1, refIds.map(refId => ({symbolId: id, refId, destPage: 0})));
  expect(failed.map((t: any) => t.refId)).toEqual([refIds[0]]);
  const linked = world.note().pages[1].filter((e: any) => { const t: any = parseTag(e.userData); return t.kind === 'reflink' && t.refId === refIds[1]; });
  expect(linked).toHaveLength(1);
});

// The reference's own ink (not its padding dot): where the user sees it.
function inkBox(page: number, refId: string) {
  const pts = world.note().pages[page]
    .filter((e: any) => { const t: any = parseTag(e.userData); return t.kind === 'ref' && t.refId === refId; })
    .flatMap((e: any) => e.stroke.points._data);
  return {minX: Math.min(...pts.map((p: any) => p.x)), minY: Math.min(...pts.map((p: any) => p.y)),
    maxX: Math.max(...pts.map((p: any) => p.x)), maxY: Math.max(...pts.map((p: any) => p.y))};
}
const onPage = (b: any) => b.minX >= 0 && b.minY >= 0 && b.maxX <= 15819 && b.maxY <= 11864;
const refIdOn = (page: number) => (parseTag(referenceStrokes(page, id)[0].userData) as any).refId;

test('repeated redefines leave each reference where it is (no drift)', async () => {
  const refId = refIdOn(1);
  const before = inkBox(1, refId);
  for (let i = 0; i < 3; i++) await redefine();
  expect(inkBox(1, refId)).toEqual(before);
});

test('REQ-049: a redefine never puts a reference past the page edge', async () => {
  const refId = refIdOn(1);
  // Move that reference against the far edge — the taller ink grows that way.
  const shift = 11864 - 10 - inkBox(1, refId).maxY;
  for (const e of world.note().pages[1]) {
    const t: any = parseTag(e.userData);
    if ((t.kind === 'ref' || t.kind === 'refpad') && t.refId === refId) e.stroke.points._data = e.stroke.points._data.map((q: any) => ({...q, y: q.y + shift}));
  }
  world.currentPage = 0;
  const marker = termElements(0, id).filter((e: any) => parseTag(e.userData).kind === 'defmark');
  const tall = [writeInk(0, 3000, 7000), writeInk(0, 3000, 5000), writeInk(0, 3000, 3000)];
  world.lasso = [...marker, ...tall];
  const done = handleTermOperationsButton();
  await until(() => getPickerState().mode === 'choice');
  chooseOperation('redefine');
  await until(() => getPickerState().mode === 'idle' || getPickerState().mode === 'message');
  if (getPickerState().mode === 'message') dismissMessage();
  await done;
  expect(onPage(inkBox(1, refId))).toBe(true);
  await expectEveryReferenceLinked();
});

test('REQ-163: Repair terms brings an off-page reference back and links it', async () => {
  const refId = refIdOn(1);
  for (const e of world.note().pages[1]) {
    const t: any = parseTag(e.userData);
    if ((t.kind === 'ref' || t.kind === 'refpad') && t.refId === refId) e.stroke.points._data = e.stroke.points._data.map((q: any) => ({...q, y: q.y - 20000}));
  }
  world.note().pages[1] = world.note().pages[1].filter((e: any) => { const t: any = parseTag(e.userData); return !(t.kind === 'reflink' && t.refId === refId); });
  await pressRepair();
  expect(onPage(inkBox(1, refId))).toBe(true);
  await expectEveryReferenceLinked();
});

// Evidence 2026-12-09 (s1r24): links written to a page other than the one
// shown stayed invisible until the note was reopened when the writer didn't
// save after inserting them. The fake doesn't model the display, so this
// pins the call order instead.
test('the writer saves after inserting links, so the tablet shows them on every page', async () => {
  const {linkReferences} = require('../../src/logic/refLinks');
  world.note().pages[1] = world.note().pages[1].filter((e: any) => parseTag(e.userData).kind !== 'reflink');
  const refIds = [...new Set(referenceStrokes(1, id).map((e: any) => (parseTag(e.userData) as any).refId))];
  world.calls = [];
  await linkReferences(world.currentFile, 1, refIds.map(refId => ({symbolId: id, refId, destPage: 0})));
  const lastInsert = world.calls.lastIndexOf('insertElements:1');
  expect(lastInsert).toBeGreaterThan(-1);
  expect(world.calls.indexOf('saveCurrentNote', lastInsert)).toBeGreaterThan(lastInsert);
});

// B-086: reloadFile can hang forever; a redefine must still finish.
test('a redefine finishes even when the tablet never returns from a reload', async () => {
  const {setReloadTimeoutMs} = require('../../src/logic/reload');
  setReloadTimeoutMs(50);
  world.hangNextReloads = 99;
  await redefine();
  setReloadTimeoutMs(5000);
  expect(getPickerState().mode).toBe('idle');
  await expectEveryReferenceLinked();
}, 60000);
