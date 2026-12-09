// CR-060 / REQ-164: Repair terms gives every term its ink preview back.
// Reference value: the preview path the term got when it was defined.
import {freshWorld, defineTerm} from '../helpers/scenario';
import {handleRepairButton} from '../../src/index';
import {getPickerState, dismissMessage} from '../../src/logic/pickerBridge';
import {getOrCreateTable, writeTable} from '../../src/logic/symbolTable';
import {world} from '../fakes/snPluginLib';

async function until(pred: () => boolean, ms = 8000) {
  const end = Date.now() + ms;
  while (!pred() && Date.now() < end) await new Promise(r => setTimeout(r, 5));
}
jest.setTimeout(20000);

async function pressRepair() {
  const done = handleRepairButton();
  await until(() => getPickerState().mode === 'message');
  dismissMessage();
  await done;
}

async function previewOf(id: string) {
  return (await getOrCreateTable(world.currentFile)).symbols.find(s => s.id === id)!.previewPath;
}

async function dropStoredPath(id: string) {
  const table = await getOrCreateTable(world.currentFile);
  delete table.symbols.find(s => s.id === id)!.previewPath;
  await writeTable(world.currentFile, table);
}

let id: string;
let definedPreview: string;
beforeEach(async () => {
  freshWorld();
  id = await defineTerm(2);
  definedPreview = (await previewOf(id))!;
  expect(definedPreview).toBeTruthy();
  world.currentPage = 0; // user presses Repair terms from another page
  world.calls = [];
});

test('image still on disk, path lost → path restored, no page jump, no lasso', async () => {
  await dropStoredPath(id);
  await pressRepair();
  expect(await previewOf(id)).toBe(definedPreview);
  expect(world.calls.filter(c => c.startsWith('jumpToPage') || c === 'lassoElements')).toEqual([]);
  expect(world.currentPage).toBe(0);
});

test('image gone → captured again on the term\'s page, user back where they were', async () => {
  world.files.delete(definedPreview);
  await pressRepair();
  expect(await previewOf(id)).toBe(definedPreview);
  expect(world.files.has(definedPreview)).toBe(true);
  expect(world.calls).toContain('jumpToPage:2');
  const captureAt = world.calls.indexOf('generateLassoPreview');
  expect(world.calls.lastIndexOf('jumpToPage:2', captureAt)).toBeGreaterThanOrEqual(0);
  expect(world.calls.indexOf('setLassoBoxState', captureAt)).toBeGreaterThan(captureAt);
  expect(world.currentPage).toBe(0);
});

test('image gone and path lost → captured again', async () => {
  world.files.delete(definedPreview);
  await dropStoredPath(id);
  await pressRepair();
  expect(await previewOf(id)).toBe(definedPreview);
  expect(world.files.has(definedPreview)).toBe(true);
});

test('preview fine → nothing touched', async () => {
  await pressRepair();
  expect(await previewOf(id)).toBe(definedPreview);
  expect(world.calls.filter(c => c.startsWith('jumpToPage') || c === 'lassoElements' || c === 'generateLassoPreview')).toEqual([]);
});
