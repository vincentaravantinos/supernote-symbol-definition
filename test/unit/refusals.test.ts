import {duplicateCopiesRefusal} from '../../src/logic/refusals';

// REQ-048 / REQ-078 / REQ-113: one wording, naming the copies' pages and
// what the user was trying to do.
test.each([
  ['redefining', 'This term has more than one physical copy (pages 2, 5) — delete all but one before redefining.'],
  ['assigning a definition', 'This term has more than one physical copy (pages 2, 5) — delete all but one before assigning a definition.'],
  ['finding its usages', 'This term has more than one physical copy (pages 2, 5) — delete all but one before finding its usages.'],
] as const)('%s', (action, text) => {
  expect(duplicateCopiesRefusal([1, 4], action)).toBe(text);
});
