#!/usr/bin/env node
// Interactive runner for TEST_CASES.md's fenced ```yaml test-case blocks.
// Usage: node scripts/run-tests.js [--case TC-NNN] [--pending]
'use strict';

const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');

const FILE = path.join(__dirname, '..', 'TEST_CASES.md');
const BLOCK_RE = /```yaml\n([\s\S]*?)\n```/g;

function loadCases(content) {
  const cases = [];
  let match;
  while ((match = BLOCK_RE.exec(content))) {
    const start = match.index + '```yaml\n'.length;
    const end = start + match[1].length;
    cases.push({ start, end, data: YAML.parse(match[1]) });
  }
  return cases;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

// A case is fully recorded once every expected check has an answer from
// the most recent run. Fewer checks (or none) means pending, whether
// because it was never run or a prior run was quit partway through.
function isPending(tc) {
  const n = tc.data.last_result?.checks?.length ?? 0;
  return n < tc.data.expected.length;
}

function printCase(tc) {
  const { id, title, traces_to, known_limitation, steps, expected } = tc.data;
  console.log(`\n=== ${id} — ${title} ===`);
  console.log(`Traces to: ${Array.isArray(traces_to) ? traces_to.join(', ') : traces_to}`);
  if (known_limitation) console.log(known_limitation);
  console.log('\nSteps:');
  steps.forEach((s, i) => console.log(`  ${i + 1}. ${s}`));
  console.log('\nExpected:');
  expected.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
}

// Ask p/f/s/q for one check. Returns { status, note } or 'quit'.
async function askOne(prompt, checkText, index, total) {
  let answer = '';
  while (!['p', 'f', 's', 'q'].includes(answer)) {
    const line = await prompt(
      `\n[${index}/${total}] ${checkText}\nResult? [p]ass / [f]ail / [s]kip / [q]uit: `,
    );
    if (line === null) return 'quit'; // stdin closed
    answer = line.trim().toLowerCase();
  }
  if (answer === 'q') return 'quit';
  if (answer === 's') return { status: 'skip', note: null };
  if (answer === 'p') return { status: 'pass', note: null };
  const noteLine = await prompt('Note (what specifically failed) — optional: ');
  return { status: 'fail', note: noteLine ? noteLine.trim() || null : null };
}

// Runs every check in one test case, resuming from the next unanswered
// check if it was left partial by an earlier run.
async function ask(prompt, tc) {
  printCase(tc);
  const checks = tc.data.last_result?.checks ? [...tc.data.last_result.checks] : [];
  for (let i = checks.length; i < tc.data.expected.length; i++) {
    const result = await askOne(prompt, tc.data.expected[i], i + 1, tc.data.expected.length);
    if (result === 'quit') {
      if (checks.length > 0) {
        tc.data.last_result = { date: today(), checks };
        tc.touched = true;
      }
      return 'quit';
    }
    checks.push(result);
  }
  tc.data.last_result = { date: today(), checks };
  tc.touched = true;
  return 'done';
}

// Ask [r]esume/[s]tart over when TEST_CASES.md's own recorded state shows
// a mix of already-fully-answered cases and still-pending ones — based
// purely on that data, not on tracking any specific prior process run.
async function askResumeOrFresh(prompt, pendingCases, doneCount) {
  const ids = pendingCases.map(tc => tc.data.id).join(', ');
  let answer = '';
  while (!['r', 's'].includes(answer)) {
    const line = await prompt(
      `\n${pendingCases.length} case(s) still need testing (${ids}); ${doneCount} ` +
        `already fully recorded.\n[r]esume with just the untested ones, or ` +
        `[s]tart a full fresh run (re-test everything): `,
    );
    if (line === null) return 'resume'; // stdin closed — default to resume, least destructive
    answer = line.trim().toLowerCase();
  }
  return answer === 'r' ? 'resume' : 'fresh';
}

// Re-reads the file fresh and locates each touched case by id, rather
// than trusting byte offsets captured when this run started — otherwise
// any edit made to TEST_CASES.md by something else while this run was in
// progress (another process, a concurrent edit) gets silently discarded
// when this reconstructs the "whole" file from its own stale snapshot.
function writeBack(cases) {
  const touchedData = new Map();
  for (const tc of cases) {
    if (tc.touched) touchedData.set(tc.data.id, tc.data);
  }
  if (touchedData.size === 0) return 0;

  const freshContent = fs.readFileSync(FILE, 'utf8');
  const freshCases = loadCases(freshContent).filter(tc => touchedData.has(tc.data.id));
  freshCases.sort((a, b) => b.start - a.start);

  let updated = freshContent;
  for (const tc of freshCases) {
    const newYaml = YAML.stringify(touchedData.get(tc.data.id)).trimEnd();
    updated = updated.slice(0, tc.start) + newYaml + updated.slice(tc.end);
  }
  fs.writeFileSync(FILE, updated);
  return freshCases.length;
}

async function main() {
  const args = process.argv.slice(2);
  const caseFilter = args.includes('--case')
    ? args[args.indexOf('--case') + 1]
    : null;
  const pendingOnly = args.includes('--pending');

  const content = fs.readFileSync(FILE, 'utf8');
  const cases = loadCases(content);

  const rl = readline.createInterface({ input: stdin, output: stdout });
  const lines = rl[Symbol.asyncIterator]();
  async function prompt(text) {
    stdout.write(text);
    const { value, done } = await lines.next();
    return done ? null : value;
  }

  let toRun;
  if (caseFilter) {
    toRun = cases.filter(tc => tc.data.id === caseFilter);
  } else if (pendingOnly) {
    toRun = cases.filter(isPending);
  } else {
    // No explicit filter: if TEST_CASES.md's own data shows a mix of
    // done and pending cases, ask which the user wants rather than
    // silently picking one. If everything's pending (fresh) or
    // everything's done (full re-run), there's nothing ambiguous to ask.
    const pendingCases = cases.filter(isPending);
    const doneCount = cases.length - pendingCases.length;
    if (pendingCases.length > 0 && doneCount > 0) {
      const choice = await askResumeOrFresh(prompt, pendingCases, doneCount);
      if (choice === 'resume') {
        toRun = pendingCases;
      } else {
        // Fresh start: clear existing results first, otherwise ask()'s
        // own resume-from-partial logic sees every already-answered case
        // as "nothing left to ask" and silently reuses the old answers
        // instead of re-prompting.
        for (const tc of cases) tc.data.last_result = { date: null, checks: null };
        toRun = cases;
      }
    } else {
      toRun = cases;
    }
  }

  if (toRun.length === 0) {
    console.log('No matching test cases.');
    rl.close();
    return;
  }

  let casesRecorded = 0;
  let checksPass = 0, checksFail = 0, checksSkip = 0;
  let quit = false;

  for (const tc of toRun) {
    const outcome = await ask(prompt, tc);
    if (outcome === 'quit') {
      quit = true;
      break;
    }
    casesRecorded++;
    for (const c of tc.data.last_result.checks) {
      if (c.status === 'pass') checksPass++;
      else if (c.status === 'fail') checksFail++;
      else if (c.status === 'skip') checksSkip++;
    }
  }
  rl.close();

  const written = writeBack(cases);
  console.log(
    `\n${casesRecorded} case(s) fully recorded (${written} case(s) written to ` +
      `TEST_CASES.md): ${checksPass} check(s) passed, ${checksFail} failed, ` +
      `${checksSkip} skipped${quit ? ', stopped early' : ''}.`,
  );
}

main();
