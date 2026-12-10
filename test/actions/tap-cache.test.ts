// B-088: page numbers can change underneath the tap cache (a page inserted
// or deleted elsewhere) — the first tap after arriving on a page must read
// that page fresh, even if it was cached before.
import {freshWorld, defineTerm, insertReference} from '../helpers/scenario';
import {onMotionDown, onMotionUp, noteButtonPress} from '../../src/index';
import * as fs from 'fs';
import * as path from 'path';
import {world} from '../fakes/snPluginLib';

beforeEach(async () => {
  freshWorld();
  const id = await defineTerm(0);
  await insertReference(2, id);
});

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
  const NOTE_READS = /^(getElements|getNoteTotalPageNum)/;

  test('drops the tap', async () => {
    world.currentPage = 2;
    await onMotionDown();
    world.calls = [];
    const tap = onMotionUp(5, 5);
    noteButtonPress();
    await tap;
    expect(world.calls.filter(c => NOTE_READS.test(c))).toEqual([]);
  });

  test('a press before the touch doesn\'t', async () => {
    world.currentPage = 2;
    noteButtonPress();
    await new Promise(r => setTimeout(r, 5));
    await onMotionDown();
    world.calls = [];
    await onMotionUp(5, 5);
    expect(world.calls.some(c => NOTE_READS.test(c))).toBe(true);
  });

  test('both sidebar/toolbar button handlers record the press first', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/index.ts'), 'utf8');
    for (const fn of ['handleTermsButton', 'handleTermOperationsButton']) {
      const body = src.split(`export async function ${fn}(): Promise<void> {`)[1] ?? '';
      expect({fn, first: body.trim().split('\n')[0].trim()}).toEqual({fn, first: 'noteButtonPress();'});
    }
  });
});
