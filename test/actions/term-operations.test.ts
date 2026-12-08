// CR-054: the Term Operations button against the fake tablet — one
// operation runs directly; several show a choice; closing changes nothing;
// detaching doesn't ask.
import {freshWorld, defineTerm, writeInk, termElements} from '../helpers/scenario';
import {handleTermOperationsButton} from '../../src/index';
import {getPickerState, setPickerListener, chooseOperation} from '../../src/logic/pickerBridge';
import {assignDefinitionAction} from '../../src/logic/assignDefinitionAction';
import {getOrCreateTable} from '../../src/logic/symbolTable';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

const WRITES = /^(insertElements|deleteElements|modifyElements)/;
let modes: string[] = [];

beforeEach(() => {
  freshWorld();
  modes = [];
  setPickerListener(() => modes.push(getPickerState().mode));
});

const marker = (page: number, id: string) => termElements(page, id).filter((e: any) => parseTag(e.userData).kind === 'defmark');
const definition = (page: number, id: string) =>
  world.note().pages[page].filter((e: any) => { const t = parseTag(e.userData); return t.kind === 'defcontent' && t.id === id; });

async function untilMode(mode: string) {
  for (let i = 0; i < 500 && getPickerState().mode !== mode; i++) await new Promise(r => setImmediate(r));
  expect(getPickerState().mode).toBe(mode);
}

test('REQ-360/400: plain handwriting is defined at once, no choice', async () => {
  world.currentPage = 0;
  world.lasso = [writeInk(0, 3000, 3000)];
  await handleTermOperationsButton();
  expect((await getOrCreateTable(world.currentFile)).symbols).toHaveLength(1);
  expect(modes).not.toContain('choice');
});

test('REQ-370/390: marker + new ink offers a choice; closing it writes nothing', async () => {
  const id = await defineTerm(0);
  world.lasso = [...marker(0, id), writeInk(0, 3000, 6000)];
  const done = handleTermOperationsButton();
  await untilMode('choice');
  expect(getPickerState().choices.map(c => c.label)).toEqual(['Redefine term', 'Assign definition', 'Find usages']);
  world.calls = [];
  chooseOperation(null);
  await done;
  expect(world.calls.filter(c => WRITES.test(c))).toEqual([]);
});

test('REQ-380/440: choosing Detach definition detaches it without asking', async () => {
  const id = await defineTerm(0);
  const msg = await assignDefinitionAction(world.currentFile, 0, id, [writeInk(0, 3000, 6000)]);
  expect(msg).toBeNull();
  expect(definition(0, id).length).toBeGreaterThan(0);
  world.lasso = marker(0, id);
  const done = handleTermOperationsButton();
  await untilMode('choice');
  expect(getPickerState().choices.map(c => c.label)).toEqual(['Detach definition', 'Find usages']);
  chooseOperation('detach');
  await done;
  expect(modes).not.toContain('confirm');
  expect(definition(0, id)).toEqual([]);
});
