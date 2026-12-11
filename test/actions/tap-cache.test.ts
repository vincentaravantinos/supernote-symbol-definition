// B-088: page numbers can change underneath the tap cache (a page inserted
// or deleted elsewhere) — the first tap after arriving on a page must read
// that page fresh, even if it was cached before.
import {freshWorld, defineTerm, insertReference, eraseTerm} from '../helpers/scenario';
import {onMotionDown, onMotionUp, noteButtonPress} from '../../src/index';
import {ensurePageLoaded, hitTest, hitTestOrphan, invalidateAllLoadedPages} from '../../src/logic/refRectCache';
import {getPickerState, dismissHighlight, dismissMessage} from '../../src/logic/pickerBridge';
import * as fs from 'fs';
import * as path from 'path';
import {world} from '../fakes/snPluginLib';

let termId: string;
beforeEach(async () => {
  freshWorld();
  invalidateAllLoadedPages();
  termId = await defineTerm(0);
  await insertReference(2, termId);
});

// A screen point on the reference on `page` (found through the tap areas
// the plugin itself reads — geometry isn't what these tests check).
async function referencePoint(page: number): Promise<{x: number; y: number}> {
  await ensurePageLoaded(world.currentFile, page);
  for (let y = 0; y < 1872; y += 4) for (let x = 0; x < 1404; x += 4) {
    if (hitTest(page, x, y) || hitTestOrphan(page, x, y)) { invalidateAllLoadedPages(); return {x, y}; }
  }
  throw new Error(`no reference on page ${page}`);
}

async function waitForMode(mode: string, ms = 2000): Promise<boolean> {
  const end = Date.now() + ms;
  while (getPickerState().mode !== mode && Date.now() < end) await new Promise(r => setTimeout(r, 5));
  return getPickerState().mode === mode;
}

// A finger tap on the reference; `hostJumpMs` = when the tablet itself
// follows the reference's link to page 0, counted from the lift.
async function tapReference(hostJumpMs: number | null, pressButton = false): Promise<void> {
  const {x, y} = await referencePoint(2);
  world.currentPage = 2;
  await onMotionDown();
  world.calls = [];
  if (hostJumpMs !== null) world.hostJump = {page: 0, at: Date.now() + hostJumpMs};
  const tap = onMotionUp(x, y);
  if (pressButton) noteButtonPress();
  await tap;
}

async function tapOn(page: number) {
  world.currentPage = page;
  await onMotionDown();
  await onMotionUp(5, 5); // anywhere: the read is what matters here
}

test('after a page is inserted, the next tap on the same page number reads it fresh', async () => {
  await tapOn(2);                          // page 2 (with the reference) cached
  world.note().pages.splice(1, 0, []);     // a page inserted before it: its content moves to 3
  world.calls = [];
  await tapOn(2);                          // same page number, new content
  expect(world.calls).toContain('getElements:2');
});

test('after a page is deleted, likewise', async () => {
  await tapOn(2);
  world.note().pages.splice(0, 1);
  world.calls = [];
  await tapOn(2);
  expect(world.calls).toContain('getElements:2');
});

// B-091: a finger tap the tablet's own panel or menu handles (canHandwrite
// false while it's open) must not also react on the page underneath.
describe('taps on the tablet\'s own panels', () => {
  const NOTE_READS = /^(getElements|getNoteTotalPageNum)/;

  test('panel open at finger down → the tap is ignored', async () => {
    world.currentPage = 2;
    world.canHandwrite = false;
    await onMotionDown();
    world.calls = [];
    await onMotionUp(5, 5);
    expect(world.calls.filter(c => NOTE_READS.test(c))).toEqual([]);
  });

  test('panel closed again by the lift → still ignored (the down-time answer counts)', async () => {
    world.currentPage = 2;
    world.canHandwrite = false;
    await onMotionDown();
    world.canHandwrite = true;
    world.calls = [];
    await onMotionUp(5, 5);
    expect(world.calls.filter(c => NOTE_READS.test(c))).toEqual([]);
  });

  test('canHandwrite fails → the tap is handled as usual', async () => {
    world.currentPage = 2;
    world.canHandwrite = 'fail';
    await onMotionDown();
    world.calls = [];
    await onMotionUp(5, 5);
    expect(world.calls.some(c => NOTE_READS.test(c))).toBe(true);
  });
});

// B-091: a tap on our own button in the sidebar's plugin list reaches the
// listener too; the button press follows the lift within ~150 ms.
describe('a button press right after the lift', () => {
  test('drops the tap', async () => {
    await tapReference(null, true);
    await new Promise(r => setTimeout(r, 50));
    expect(world.calls).not.toContain('showPluginView');
  });

  test('a press before the touch doesn\'t', async () => {
    noteButtonPress();
    await new Promise(r => setTimeout(r, 5));
    await tapReference(null);
    expect(await waitForMode('highlight')).toBe(true);
    dismissHighlight();
    await waitForMode('idle');
  });

  test('a tap on nothing doesn\'t wait for one', async () => {
    world.currentPage = 2;
    await onMotionDown();
    const start = Date.now();
    await onMotionUp(5, 5);
    expect(Date.now() - start).toBeLessThan(150);
  });

  test('both sidebar/toolbar button handlers record the press first', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/index.ts'), 'utf8');
    for (const fn of ['handleTermsButton', 'handleTermOperationsButton']) {
      const body = src.split(`export async function ${fn}(): Promise<void> {`)[1] ?? '';
      expect({fn, first: body.trim().split('\n')[0].trim()}).toEqual({fn, first: 'noteButtonPress();'});
    }
  });
});

// B-092: the tablet follows a tapped reference's link by itself, ~240 ms
// after the lift. The tap must still get its reaction.
describe('the tablet jumps to the term\'s page soon after the lift', () => {
  test('live term: spotlight, same as without the jump', async () => {
    await tapReference(240);
    expect(await waitForMode('highlight')).toBe(true);
    dismissHighlight();
    await waitForMode('idle');
  });

  test('term erased by hand: "no longer exists" message (TC-020)', async () => {
    eraseTerm(0, termId);
    await tapReference(240);
    expect(await waitForMode('message', 3000)).toBe(true);
    expect(getPickerState().message).toMatch(/no longer exists/);
    dismissMessage();
    await waitForMode('idle');
  });
});
