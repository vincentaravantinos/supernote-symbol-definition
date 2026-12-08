// B-080: a failed page read must not leave the page "loaded" with no tap
// areas — the next tap has to read it again.
import {freshWorld, defineTerm} from '../helpers/scenario';
import {ensurePageLoaded, hitTestDef} from '../../src/logic/refRectCache';
import {world} from '../fakes/snPluginLib';

beforeEach(() => freshWorld());

const anyDefHit = (page: number) => {
  for (let x = 0; x < 1404; x += 10) for (let y = 0; y < 1872; y += 10) if (hitTestDef(page, x, y)) return true;
  return false;
};

test('after a failed read, the next load reads the page again and finds the term', async () => {
  await defineTerm(0);
  world.failNextReads = 1;
  await ensurePageLoaded(world.currentFile, 0);
  expect(anyDefHit(0)).toBe(false);
  world.calls = [];
  await ensurePageLoaded(world.currentFile, 0);
  expect(world.calls).toContain('getElements:0');
  expect(anyDefHit(0)).toBe(true);
});
