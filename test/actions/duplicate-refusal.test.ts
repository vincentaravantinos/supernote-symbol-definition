// "Duplicate refusal" argument (REQ-048, REQ-078, REQ-113): every lasso
// action on a term with two physical copies is refused with the shared
// message. Manual TC-017 shows the message on the tablet for one path.
import {freshWorld, defineTerm, copyPasteTerm, termElements, writeInk} from '../helpers/scenario';
import {world} from '../fakes/snPluginLib';
import {handleLassoButton} from '../../src/index';
import {getPickerState, dismissMessage} from '../../src/logic/pickerBridge';
import {duplicateCopiesRefusal} from '../../src/logic/refusals';
import {BTN_DEFINE_ID, BTN_USAGES_ID, BTN_ASSIGN_ID} from '../../src/constants';

async function pressAndReadMessage(buttonId: number): Promise<string | null> {
  const done = handleLassoButton(buttonId);
  for (let i = 0; i < 500 && getPickerState().mode !== 'message'; i++) await new Promise(r => setImmediate(r));
  const msg = getPickerState().mode === 'message' ? getPickerState().message : null;
  dismissMessage();
  await done;
  return msg;
}

let id: string;
beforeEach(async () => {
  freshWorld();
  id = await defineTerm(0);
  copyPasteTerm(0, 2, id);
  world.currentPage = 0;
});

test('redefine is refused (REQ-048)', async () => {
  world.lasso = [...termElements(0, id), writeInk(0, 9000, 3000)];
  expect(await pressAndReadMessage(BTN_DEFINE_ID)).toBe(duplicateCopiesRefusal([0, 2], 'redefining'));
});

test('assign definition is refused (REQ-113)', async () => {
  world.lasso = [...termElements(0, id), writeInk(0, 9000, 3000)];
  expect(await pressAndReadMessage(BTN_ASSIGN_ID)).toBe(duplicateCopiesRefusal([0, 2], 'assigning a definition'));
});

test('find usages is refused (REQ-078)', async () => {
  world.lasso = termElements(0, id);
  expect(await pressAndReadMessage(BTN_USAGES_ID)).toBe(duplicateCopiesRefusal([0, 2], 'finding its usages'));
});
