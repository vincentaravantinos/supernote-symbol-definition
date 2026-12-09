// B-060: the host sometimes doesn't follow a reference's link. The plugin
// then jumps to the term's page itself. The fake never follows links on
// its own — exactly that failing case.
import {freshWorld} from '../helpers/scenario';
import {navigateToDefinition} from '../../src/logic/highlightManager';
import {world} from '../fakes/snPluginLib';

beforeEach(() => freshWorld());

test('when the link does not navigate, the plugin jumps to the term page itself', async () => {
  world.currentPage = 2;
  world.calls = [];
  expect(await navigateToDefinition(world.currentFile, 0)).toBe(true);
  expect(world.currentPage).toBe(0);
  const jump = world.calls.indexOf('jumpToPage:0');
  expect(jump).toBeGreaterThan(world.calls.indexOf('closePluginView'));
  expect(world.calls.indexOf('showPluginView')).toBeGreaterThan(jump);
});

test('when the link already navigated, no extra jump', async () => {
  world.currentPage = 0;
  world.calls = [];
  expect(await navigateToDefinition(world.currentFile, 0)).toBe(true);
  expect(world.calls).not.toContain('jumpToPage:0');
});

test('B-060 jump: still lands when the jump takes a while', async () => {
  world.currentPage = 2;
  world.jumpLatencyReads = 8;
  expect(await navigateToDefinition(world.currentFile, 0)).toBe(true);
});
