import {world, PluginFileAPI, PluginCommAPI} from '../fakes/snPluginLib';

beforeEach(() => world.reset());

test('a stroke added to the world can be read back with its points', async () => {
  world.note();
  world.addStroke(1, [{x: 10, y: 20}, {x: 30, y: 40}], 'TD_REF:a:b');
  const res: any = await PluginFileAPI.getElements(1, world.currentFile);
  expect(res.success).toBe(true);
  expect(res.result).toHaveLength(1);
  expect(res.result[0].userData).toBe('TD_REF:a:b');
  expect(await res.result[0].stroke.points.getRange(0, 2)).toEqual([{x: 10, y: 20}, {x: 30, y: 40}]);
});

test('injected read failure fails exactly one read', async () => {
  world.note();
  world.failNextReads = 1;
  expect((await PluginFileAPI.getElements(0, world.currentFile) as any).success).toBe(false);
  expect((await PluginFileAPI.getElements(0, world.currentFile) as any).success).toBe(true);
});

test('jumpToPage moves the current page', async () => {
  await PluginCommAPI.jumpToPage(2);
  expect(((await PluginCommAPI.getCurrentPageNum()) as any).result).toBe(2);
});

test('after a delete, an insert on that page lands nothing until the note is saved (B-079)', async () => {
  world.note();
  const old = world.addStroke(1, [{x: 50, y: 60}]);
  await PluginFileAPI.deleteElements(world.currentFile, 1, [old.numInPage]);
  const el = {type: 0, userData: 'TD_REF:a:b', stroke: {points: {_data: [{x: 1, y: 1}]}, pressures: {_data: [1000]}}};
  expect(((await PluginFileAPI.insertElements(world.currentFile, 1, [el])) as any).success).toBe(true);
  expect(world.note().pages[1]).toHaveLength(0);
  const {PluginNoteAPI} = require('../fakes/snPluginLib');
  await PluginNoteAPI.saveCurrentNote();
  await PluginFileAPI.insertElements(world.currentFile, 1, [el]);
  expect(world.note().pages[1]).toHaveLength(1);
});
