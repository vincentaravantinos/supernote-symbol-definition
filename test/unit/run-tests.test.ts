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

// CR-053: on a Fail, the runner saves what a diagnosis needs and can open
// a Claude session on it.
const {logSlice, failureReport} = require('../../scripts/test-cases-lib');

test("a case's log slice starts at its own start marker (the last one)", () => {
  const log = [
    'a', '12:00 I/TestRunner( 1): === TC-X start', 'b',
    '12:01 I/TestRunner( 1): === TC-Y start', 'c',
    '12:02 I/TestRunner( 1): === TC-X start', 'd', 'e',
  ].join('\n');
  expect(logSlice(log, 'TC-X')).toBe('12:02 I/TestRunner( 1): === TC-X start\nd\ne');
  expect(logSlice(log, 'TC-Z')).toBe(log); // no marker: keep everything
});

test('the failure report names the case, the steps done, the failed check, the note and the log', () => {
  const chunk = {steps: [{n: 4, text: 'Go back.'}, {n: 5, text: 'Lasso it and press X.'}], expect: ['A message appears.'], firstCheck: 1};
  const r = failureReport({tc: {data: {id: 'TC-X', title: 'Thing', steps: sample.data.steps}}, chunk, check: 'A message appears.', note: 'no message', logFile: 'test-logs/x.log', runLog: 'test-logs/run.log'});
  expect(r).toContain('TC-X — Thing');
  expect(r).toContain('1. Open a note.');
  expect(r).toContain('5. Lasso it and press X.');
  expect(r).not.toContain('6. Close the note.');
  expect(r).toContain('A message appears.');
  expect(r).toContain('no message');
  expect(r).toContain('test-logs/x.log');
  expect(r).toContain('test-logs/run.log'); // earlier cases set up the state
});

// Saving must never overwrite a case edited while the run was going: only
// the results are written back, into the case as it is now.
const {mergeResult} = require('../../scripts/test-cases-lib');

test('saving keeps the current steps and writes only the results', () => {
  const loaded = {id: 'TC-X', steps: [{do: 'a', expect: 'old'}], last_result: {date: 'd', checks: [{status: 'pass'}]}};
  const fresh = {id: 'TC-X', steps: [{do: 'a', expect: 'old'}, 'new step'], last_result: null};
  expect(mergeResult(fresh, loaded)).toEqual({...fresh, last_result: loaded.last_result});
});

test('results recorded against different checks are dropped, not misapplied', () => {
  const loaded = {id: 'TC-X', steps: [{do: 'a', expect: 'old'}], last_result: {date: 'd', checks: [{status: 'pass'}]}};
  const fresh = {id: 'TC-X', steps: [{do: 'a', expect: 'changed'}], last_result: null};
  expect(mergeResult(fresh, loaded).last_result).toEqual({date: null, checks: null});
});

// CR-053: the run's logcat capture survives the tablet dropping off
// (build push, sleep, unplugging): it waits for the device and resumes.
const {keepAlive} = require('../../scripts/test-cases-lib');
const {EventEmitter} = require('events');

test('a capture that stops waits for the tablet and resumes, marking the gap', async () => {
  const started: boolean[] = [];
  const notes: string[] = [];
  let release: () => void = () => {};
  const children: any[] = [];
  const cap = keepAlive({
    start: (resumed: boolean) => { started.push(resumed); const c = new EventEmitter(); (c as any).kill = () => {}; children.push(c); return c; },
    waitForDevice: () => new Promise<void>(r => { release = r; }),
    note: (t: string) => notes.push(t),
  });
  children[0].emit('exit');           // the tablet dropped off
  expect(started).toEqual([false]);   // not restarted before it's back
  release();
  await new Promise(r => setImmediate(r));
  expect(started).toEqual([false, true]);
  expect(notes).toEqual([expect.stringMatching(/stopped/), expect.stringMatching(/resumed/)]);
  cap.stop();
  children[1].emit('exit');           // stopping on purpose doesn't restart
  release();
  await new Promise(r => setImmediate(r));
  expect(started).toEqual([false, true]);
});
