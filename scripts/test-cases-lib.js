// Pure helpers for run-tests.js (no YAML here: Jest can't load `yaml`'s
// browser build, and these are what the unit tests cover).
//
// CR-051: a step is either a plain action (string) or {do, expect}, where
// expect is one check or a list of them, checked right after that step.
'use strict';

function normalize(step) {
  if (typeof step === 'string') return { text: step, expect: [] };
  const expect = step.expect == null ? [] : Array.isArray(step.expect) ? step.expect : [step.expect];
  return { text: step.do, expect };
}

// Every check of a case, in step order — one last_result.checks entry each.
function expectations(tc) {
  return tc.data.steps.flatMap(s => normalize(s).expect);
}

// Actions grouped up to and including the next step with an expectation;
// actions after the last expectation form a final chunk with none.
function chunks(tc) {
  const out = [];
  let current = [];
  let check = 0;
  tc.data.steps.forEach((s, i) => {
    const { text, expect } = normalize(s);
    current.push({ n: i + 1, text });
    if (expect.length > 0) {
      out.push({ steps: current, expect, firstCheck: check });
      check += expect.length;
      current = [];
    }
  });
  if (current.length > 0) out.push({ steps: current, expect: [], firstCheck: check });
  return out;
}

// A case is fully recorded once every check has an answer from the most
// recent run. Fewer (or none) means pending — never run, or quit partway.
function isPending(tc) {
  const n = tc.data.last_result?.checks?.length ?? 0;
  return n < expectations(tc).length;
}

// The chunks still to ask, resuming at the first unanswered check: a
// partly answered chunk keeps only its unanswered checks.
function remainingChunks(tc) {
  const answered = tc.data.last_result?.checks?.length ?? 0;
  return chunks(tc)
    .filter(c => c.expect.length > 0 && c.firstCheck + c.expect.length > answered)
    .map(c => {
      const skip = Math.max(0, answered - c.firstCheck);
      return { ...c, expect: c.expect.slice(skip), firstCheck: c.firstCheck + skip };
    });
}

// A manual case the runner can't ask anything for — refuse to run rather
// than record empty results over real ones.
function formatError(tc) {
  const { id } = tc.data;
  if (tc.data.expected) return `${id}: uses the old separate \`expected:\` list — put each check on its step (do/expect).`;
  if (expectations(tc).length === 0) return `${id}: no step has an \`expect\` — nothing to check.`;
  return null;
}

module.exports = { normalize, expectations, chunks, isPending, remainingChunks, formatError };
