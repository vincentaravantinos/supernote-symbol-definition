// B-088: page numbers can change underneath the tap cache (a page inserted
// or deleted elsewhere) — the first tap after arriving on a page must read
// that page fresh, even if it was cached before.
import {freshWorld, defineTerm, insertReference} from '../helpers/scenario';
import {onMotionDown, onMotionUp} from '../../src/index';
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
