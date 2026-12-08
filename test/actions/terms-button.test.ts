// CR-055: the Terms toolbar button opens the picker, which also runs Find
// orphans and Repair terms.
import {freshWorld, defineTerm, termLinks} from '../helpers/scenario';
import {handleTermsButton} from '../../src/index';
import {getPickerState, setPickerListener, selectSymbol, chooseAction, chooseResult, dismissMessage} from '../../src/logic/pickerBridge';
import {world} from '../fakes/snPluginLib';

const WRITES = /^(insertElements|deleteElements|modifyElements)/;
let modes: string[] = [];
beforeEach(() => { freshWorld(); modes = []; setPickerListener(() => modes.push(getPickerState().mode)); });

async function untilMode(mode: string) {
  for (let i = 0; i < 500 && getPickerState().mode !== mode; i++) await new Promise(r => setImmediate(r));
  expect(getPickerState().mode).toBe(mode);
}

test('REQ-470/020: Terms opens the picker; choosing a term inserts a reference', async () => {
  const id = await defineTerm(0);
  world.currentPage = 1;
  const done = handleTermsButton();
  await untilMode('picker');
  expect(getPickerState().symbols.map(s => s.id)).toEqual([id]);
  selectSymbol(id);
  await done;
  expect(termLinks(1, id)).toHaveLength(1);
});

test('REQ-500: with no terms, the picker still opens, with an empty list', async () => {
  const done = handleTermsButton();
  await untilMode('picker');
  expect(getPickerState().symbols).toEqual([]);
  selectSymbol(null);
  await done;
});

test('REQ-480: Find orphans from the picker shows the orphan list', async () => {
  await defineTerm(0);
  const done = handleTermsButton();
  await untilMode('picker');
  chooseAction('orphans');
  await untilMode('results');
  expect(getPickerState().results?.kind).toBe('orphans');
  chooseResult(null);
  await done;
  expect(modes).not.toContain('notice'); // never "Busy — please wait."
});

test('REQ-490: Repair terms from the picker runs the repair and confirms it', async () => {
  await defineTerm(0);
  const done = handleTermsButton();
  await untilMode('picker');
  chooseAction('repair');
  await untilMode('message');
  expect(getPickerState().message).not.toMatch(/Busy/);
  dismissMessage();
  await done;
  expect(modes).not.toContain('notice');
});

test('Cancel writes nothing', async () => {
  await defineTerm(0);
  const done = handleTermsButton();
  await untilMode('picker');
  world.calls = [];
  selectSymbol(null);
  await done;
  expect(world.calls.filter(c => WRITES.test(c))).toEqual([]);
});
