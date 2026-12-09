import {world} from '../fakes/snPluginLib';
import {buildRefTag} from '../../src/utils/tags';
import {getElementsUntil} from '../../src/logic/resolve';

// B-084: a read right after a write can come back successful but empty
// while the host reloads the page.
beforeEach(() => {
  world.reset();
  world.note();
  world.addStroke(0, [{x: 1, y: 1}, {x: 2, y: 2}], buildRefTag('sym', 'ref'));
  world.writtenSinceRead.add(0); // the plugin just wrote to the current page
});

const hasStrokes = (els: any[]) => els.length > 0;

test('retries past an empty read until the elements are there', async () => {
  world.emptyNextReads = 2;
  const res = await getElementsUntil(world.currentFile, 0, hasStrokes, 6, 0);
  expect(res.success).toBe(true);
  expect(res.result).toHaveLength(1);
});

test('gives up after the bound and returns the last read', async () => {
  world.emptyNextReads = 10;
  const res = await getElementsUntil(world.currentFile, 0, hasStrokes, 3, 0);
  expect(res.result).toHaveLength(0);
  expect(world.calls.filter(c => c === 'getElements:0')).toHaveLength(3);
});
