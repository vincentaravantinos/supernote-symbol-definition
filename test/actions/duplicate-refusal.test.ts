// "Duplicate refusal" argument (REQ-048, REQ-078, REQ-113): every lasso
// action on a term with two physical copies is refused with the shared
// message. Manual TC-017 shows the message on the tablet for one path.
import {freshWorld, defineTerm, copyPasteTerm, termElements, writeInk} from '../helpers/scenario';
import {world} from '../fakes/snPluginLib';
import {handleTermOperationsButton} from '../../src/index';
import {getPickerState, dismissMessage, chooseOperation} from '../../src/logic/pickerBridge';
import type {TermOp} from '../../src/logic/termOperations';
import {duplicateCopiesRefusal} from '../../src/logic/refusals';

const settle = () => new Promise(r => setImmediate(r));

// Press Term Operations; pick `op` if a choice appears; return the message.
async function pressAndReadMessage(op: TermOp): Promise<string | null> {
  const done = handleTermOperationsButton();
  for (let i = 0; i < 500 && !['message', 'choice'].includes(getPickerState().mode); i++) await settle();
  if (getPickerState().mode === 'choice') chooseOperation(op);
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
  expect(await pressAndReadMessage('redefine')).toBe(duplicateCopiesRefusal([0, 2], 'redefining'));
});

test('assign definition is refused (REQ-113)', async () => {
  world.lasso = [...termElements(0, id), writeInk(0, 9000, 3000)];
  expect(await pressAndReadMessage('assign')).toBe(duplicateCopiesRefusal([0, 2], 'assigning a definition'));
});

test('find usages is refused (REQ-078)', async () => {
  world.lasso = termElements(0, id);
  expect(await pressAndReadMessage('usages')).toBe(duplicateCopiesRefusal([0, 2], 'finding its usages'));
});
