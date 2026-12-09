#!/usr/bin/env node
// Interactive runner for TEST_CASES.md's fenced ```yaml test-case blocks.
// Usage: node scripts/run-tests.js [--case TC-NNN] [--pending]
'use strict';

const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const { spawn, spawnSync } = require('node:child_process');
const { expectations, isPending, remainingChunks, formatError, START, logSlice, failureReport, mergeResult, keepAlive } = require('./test-cases-lib');

const FILE = path.join(__dirname, '..', 'TEST_CASES.md');
const ORDER_FILE = path.join(__dirname, 'test-order.txt');
const LOG_DIR = path.join(__dirname, '..', 'test-logs');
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

// Run order from test-order.txt: case ids in sequence, "## …" lines as
// section headers shown before the next case. Cases not listed keep
// TEST_CASES.md order, after the listed ones.
function applyOrder(toRun) {
  if (!fs.existsSync(ORDER_FILE)) return toRun.map(tc => ({ tc, header: null }));
  const rank = new Map();
  const headers = new Map();
  let pendingHeader = null;
  for (const raw of fs.readFileSync(ORDER_FILE, 'utf8').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('##')) pendingHeader = line.replace(/^##\s*/, '');
    else if (line && !line.startsWith('#') && !rank.has(line)) {
      rank.set(line, rank.size);
      if (pendingHeader) { headers.set(line, pendingHeader); pendingHeader = null; }
    }
  }
  const sorted = [...toRun].sort((a, b) =>
    (rank.get(a.data.id) ?? Infinity) - (rank.get(b.data.id) ?? Infinity));
  // A section header shows before the first case of that section that's
  // actually being run, even if earlier ones in it were filtered out.
  const sectionOf = new Map();
  let section = null;
  for (const id of rank.keys()) { section = headers.get(id) ?? section; sectionOf.set(id, section); }
  let shown = null;
  return sorted.map(tc => {
    const sec = sectionOf.get(tc.data.id) ?? null;
    const header = sec !== shown ? sec : null;
    shown = sec;
    return { tc, header };
  });
}

// Starting a full run: clear every result *and* write that back, so a run
// quit partway leaves the unreached cases pending (resumable with
// --pending) instead of still showing their previous run's results.
function clearAll(cases) {
  for (const tc of cases.filter(isManual)) {
    tc.data.last_result = { date: null, checks: null };
    tc.touched = true;
  }
}

// Entry kinds (roles.md, Test Engineer): `outline` (planned, not yet
// executable), `verification` (covered by other evidence — automated
// tests, analysis, inspection), or a manual case (steps with do/expect).
function isManual(tc) {
  return !tc.data.outline && !tc.data.verification;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

// CR-053: continuous logcat for the whole run (device + plugin lines),
// started before the first case so no repro is lost to the ring buffer.
function startCapture() {
  const state = spawnSync('adb', ['get-state'], { encoding: 'utf8' });
  if (state.status !== 0 || !state.stdout.includes('device')) {
    console.log('No device connected — logcat is not captured for this run.');
    return null;
  }
  spawnSync('adb', ['logcat', '-G', '16M']);
  spawnSync('adb', ['logcat', '-c']);
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const file = path.join(LOG_DIR, `run-${stamp()}.log`);
  // Survives the tablet dropping off: resumes once it's back (on resume,
  // only new lines — -T 1 — not the whole buffer again).
  const capture = keepAlive({
    start: resumed => spawn('adb', ['logcat', '-v', 'time', ...(resumed ? ['-T', '1'] : [])],
      { stdio: ['ignore', fs.openSync(file, 'a'), 'ignore'] }),
    waitForDevice: () => new Promise(resolve => spawn('adb', ['wait-for-device'], { stdio: 'ignore' }).on('exit', resolve)),
    note: text => fs.appendFileSync(file, `${text}\n`),
  });
  console.log(`Capturing logcat to ${path.relative(process.cwd(), file)}`);
  return { file, stop: () => capture.stop() };
}

function mark(text) {
  spawnSync('adb', ['shell', `log -t TestRunner '${text}'`]);
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

// On a Fail: save the report (and the case's log slice), then offer to
// open a Claude session on it right here.
async function handOff(prompt, ctx, tc, chunk, check, note) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const base = path.join(LOG_DIR, `${tc.data.id}-${stamp()}`);
  let logFile = '(not captured — no device connected)';
  if (ctx.capture) {
    spawnSync('sleep', ['1']); // let logcat flush the last lines to the file
    fs.writeFileSync(`${base}.log`, logSlice(fs.readFileSync(ctx.capture.file, 'utf8'), tc.data.id));
    logFile = path.relative(process.cwd(), `${base}.log`);
  }
  const report = path.relative(process.cwd(), `${base}.md`);
  const runLog = ctx.capture ? path.relative(process.cwd(), ctx.capture.file) : null;
  fs.writeFileSync(`${base}.md`, failureReport({ tc, chunk, check, note, logFile, runLog }));
  console.log(`Saved ${report}`);
  let answer = '';
  while (!['d', 'c'].includes(answer)) {
    const line = await prompt('[d]iscuss it with Claude now, or [c]ontinue testing: ');
    if (line === null) return;
    answer = line.trim().toLowerCase();
  }
  if (answer === 'c') return;
  ctx.pauseInput();
  spawnSync('claude', [
    `Test case ${tc.data.id} just failed during a manual test run (npm run test:cases). ` +
      `Everything known is in ${report}: steps done, the failed check, my note, and this case's logcat. ` +
      'Start a bug investigation for it.',
  ], { stdio: 'inherit' });
  ctx.resumeInput();
  console.log(`\nBack to the test run (${tc.data.id}).`);
}

function printCase(tc) {
  const { id, title, traces_to, known_limitation } = tc.data;
  console.log(`\n=== ${id} — ${title} ===`);
  console.log(`Traces to: ${Array.isArray(traces_to) ? traces_to.join(', ') : traces_to}`);
  if (known_limitation) console.log(known_limitation);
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

// CR-051: walks the case step by step — the actions leading up to each
// expectation, then that expectation, asked right there. Resumes at the
// next unanswered check if an earlier run stopped partway.
async function ask(prompt, tc, ctx) {
  if (ctx.capture) mark(START(tc.data.id));
  printCase(tc);
  const total = expectations(tc).length;
  const checks = tc.data.last_result?.checks ? [...tc.data.last_result.checks] : [];
  for (const chunk of remainingChunks(tc)) {
    console.log('');
    for (const { n, text } of chunk.steps) console.log(`  ${n}. ${text}`);
    for (let i = 0; i < chunk.expect.length; i++) {
      const result = await askOne(prompt, `Expect: ${chunk.expect[i]}`, chunk.firstCheck + i + 1, total);
      if (result === 'quit') {
        if (checks.length > 0) {
          tc.data.last_result = { date: today(), checks };
          tc.touched = true;
        }
        return 'quit';
      }
      checks.push(result);
      if (result.status === 'fail') await handOff(prompt, ctx, tc, chunk, chunk.expect[i], result.note);
    }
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
    const merged = mergeResult(tc.data, touchedData.get(tc.data.id));
    if (merged.last_result.checks === null && touchedData.get(tc.data.id).last_result?.checks) {
      console.log(`${tc.data.id} was edited during the run — its results were dropped; test it again.`);
    }
    const newYaml = YAML.stringify(merged).trimEnd();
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
  const all = loadCases(content);
  const cases = all.filter(isManual);
  const errors = cases.map(formatError).filter(Boolean);
  if (errors.length > 0) {
    console.error(`TEST_CASES.md has ${errors.length} case(s) the runner can't ask — nothing run, nothing written:\n  ` + errors.join('\n  '));
    process.exitCode = 1;
    return;
  }
  const outlines = all.filter(tc => tc.data.outline);
  const verified = all.filter(tc => tc.data.verification);
  if (verified.length > 0) {
    console.log(`${verified.length} entr${verified.length === 1 ? 'y' : 'ies'} covered by verification arguments (npm test + analysis), not prompted: ` +
      verified.map(tc => tc.data.id).join(', '));
  }
  if (outlines.length > 0) {
    console.log(`WARNING: ${outlines.length} outline entr${outlines.length === 1 ? 'y' : 'ies'} not yet written as test cases: ` +
      outlines.map(tc => tc.data.id).join(', '));
  }

  // terminal: false — the TTY echoes input itself, and a Claude session
  // opened on a failure can take over the terminal cleanly.
  const rl = readline.createInterface({ input: stdin, output: stdout, terminal: false });
  const lines = rl[Symbol.asyncIterator]();
  async function prompt(text) {
    stdout.write(text);
    const { value, done } = await lines.next();
    return done ? null : value;
  }

  let toRun;
  if (caseFilter) {
    toRun = all.filter(tc => tc.data.id === caseFilter);
    if (toRun.length === 1 && !isManual(toRun[0])) {
      console.log(`${caseFilter} is not a manual case (${toRun[0].data.outline ? 'outline' : 'verification entry'}) — nothing to run.`);
      toRun = [];
    }
    // Naming one case means re-testing it — otherwise a case already fully
    // recorded asks nothing. Cleared in memory only: quitting before
    // answering anything leaves the recorded result as it was.
    for (const tc of toRun.filter(isManual)) tc.data.last_result = { date: null, checks: null };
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
        clearAll(cases);
        toRun = cases;
      }
    } else {
      // Nothing pending means a full re-run: clear old results, or ask()
      // sees every check as already answered and prompts for nothing.
      if (pendingCases.length === 0) clearAll(cases);
      toRun = cases;
    }
  }

  if (toRun.length === 0) {
    console.log('No matching test cases.');
    rl.close();
    return;
  }

  const ctx = { capture: startCapture(), pauseInput: () => rl.pause(), resumeInput: () => rl.resume() };
  let casesRecorded = 0;
  let checksPass = 0, checksFail = 0, checksSkip = 0;
  let quit = false;

  for (const { tc, header } of applyOrder(toRun)) {
    if (header) console.log(`\n\n######## ${header} ########`);
    const outcome = await ask(prompt, tc, ctx);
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
  if (ctx.capture) {
    ctx.capture.stop();
    console.log(`Logcat for this run: ${path.relative(process.cwd(), ctx.capture.file)}`);
  }

  const written = writeBack(cases);
  console.log(
    `\n${casesRecorded} case(s) fully recorded (${written} case(s) written to ` +
      `TEST_CASES.md): ${checksPass} check(s) passed, ${checksFail} failed, ` +
      `${checksSkip} skipped${quit ? ', stopped early' : ''}.`,
  );
}

main();
