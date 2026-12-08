// CR-051: expectations sit at the step where they're checked; the runner
// shows the actions leading up to each one, then asks for it right there.
const {chunks, expectations, isPending, remainingChunks} = require('../../scripts/test-cases-lib');

const tc = (steps: any[], checks: any[] | null = null) =>
  ({data: {id: 'TC-X', steps, last_result: {date: null, checks}}});

const sample = tc([
  'Open a note.',
  'Define a term.',
  {do: 'Tap the reference.', expect: 'It jumps to the term.'},
  'Go back.',
  {do: 'Lasso it and press X.', expect: ['A message appears.', 'Nothing is created.']},
  'Close the note.',
]);

test('actions are grouped with the next expectation, numbered as steps', () => {
  expect(chunks(sample)).toEqual([
    {steps: [{n: 1, text: 'Open a note.'}, {n: 2, text: 'Define a term.'}, {n: 3, text: 'Tap the reference.'}],
     expect: ['It jumps to the term.'], firstCheck: 0},
    {steps: [{n: 4, text: 'Go back.'}, {n: 5, text: 'Lasso it and press X.'}],
     expect: ['A message appears.', 'Nothing is created.'], firstCheck: 1},
    {steps: [{n: 6, text: 'Close the note.'}], expect: [], firstCheck: 3},
  ]);
});

test('every expectation is one check, in step order', () => {
  expect(expectations(sample)).toEqual(['It jumps to the term.', 'A message appears.', 'Nothing is created.']);
});

test('pending until every expectation has a result', () => {
  const two = [{status: 'pass', note: null}, {status: 'pass', note: null}];
  expect(isPending(tc(sample.data.steps, two))).toBe(true);
  expect(isPending(tc(sample.data.steps, [...two, {status: 'fail', note: null}]))).toBe(false);
});

test('resume starts in the chunk of the first unanswered check, asking only what is left', () => {
  const partial = tc(sample.data.steps, [{status: 'pass', note: null}, {status: 'pass', note: null}]);
  expect(remainingChunks(partial)).toEqual([
    {steps: [{n: 4, text: 'Go back.'}, {n: 5, text: 'Lasso it and press X.'}],
     expect: ['Nothing is created.'], firstCheck: 2},
  ]);
});

test('a fresh case asks everything; a done case nothing', () => {
  expect(remainingChunks(tc(sample.data.steps)).map((c: any) => c.firstCheck)).toEqual([0, 1]);
  const done = Array(3).fill({status: 'pass', note: null});
  expect(remainingChunks(tc(sample.data.steps, done))).toEqual([]);
});

test('a case in the old format, or with nothing to check, is reported instead of run', () => {
  const {formatError} = require('../../scripts/test-cases-lib');
  expect(formatError({data: {id: 'TC-1', steps: ['a'], expected: ['b']}})).toMatch(/TC-1/);
  expect(formatError({data: {id: 'TC-2', steps: ['a']}})).toMatch(/TC-2/);
  expect(formatError(sample)).toBeNull();
});
