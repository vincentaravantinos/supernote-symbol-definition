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

function printCase(tc) {
  const { id, title, traces_to, known_limitation, steps, expected } = tc.data;
  console.log(`\n=== ${id} — ${title} ===`);
  console.log(`Traces to: ${traces_to.join(', ')}`);
  if (known_limitation) console.log(known_limitation);
  console.log('\nSteps:');
  steps.forEach((s, i) => console.log(`  ${i + 1}. ${s}`));
  console.log(`\nExpected: ${expected}`);
}

async function ask(prompt, tc) {
  printCase(tc);
  let answer = '';
  while (!['p', 'f', 's', 'q'].includes(answer)) {
    const line = await prompt('\nResult? [p]ass / [f]ail / [s]kip / [q]uit: ');
    if (line === null) return 'quit'; // stdin closed
    answer = line.trim().toLowerCase();
  }
  if (answer === 'q') return 'quit';
  if (answer === 's') return 'skip';
  if (answer === 'p') {
    tc.data.last_result = { status: 'pass', date: today(), note: null };
    tc.touched = true;
    return 'recorded';
  }
  const noteLine = await prompt('Note (e.g. bug id) — optional: ');
  tc.data.last_result = {
    status: 'fail',
    date: today(),
    note: noteLine ? noteLine.trim() || null : null,
  };
  tc.touched = true;
  return 'recorded';
}

function writeBack(content, cases) {
  const touched = cases.filter(tc => tc.touched).sort((a, b) => b.start - a.start);
  let updated = content;
  for (const tc of touched) {
    const newYaml = YAML.stringify(tc.data).trimEnd();
    updated = updated.slice(0, tc.start) + newYaml + updated.slice(tc.end);
  }
  if (touched.length > 0) fs.writeFileSync(FILE, updated);
  return touched.length;
}

async function main() {
  const args = process.argv.slice(2);
  const caseFilter = args.includes('--case')
    ? args[args.indexOf('--case') + 1]
    : null;
  const pendingOnly = args.includes('--pending');

  const content = fs.readFileSync(FILE, 'utf8');
  const cases = loadCases(content);

  const toRun = cases.filter(tc => {
    if (caseFilter && tc.data.id !== caseFilter) return false;
    if (pendingOnly && tc.data.last_result?.status) return false;
    return true;
  });

  if (toRun.length === 0) {
    console.log('No matching test cases.');
    return;
  }

  const rl = readline.createInterface({ input: stdin, output: stdout });
  const lines = rl[Symbol.asyncIterator]();
  async function prompt(text) {
    stdout.write(text);
    const { value, done } = await lines.next();
    return done ? null : value;
  }

  let recorded = 0;
  let skipped = 0;
  let quit = false;

  for (const tc of toRun) {
    const outcome = await ask(prompt, tc);
    if (outcome === 'quit') {
      quit = true;
      break;
    }
    if (outcome === 'skip') skipped++;
    if (outcome === 'recorded') recorded++;
  }
  rl.close();

  const written = writeBack(content, cases);
  console.log(
    `\n${recorded} recorded (${written} written to TEST_CASES.md), ${skipped} skipped${
      quit ? ', stopped early' : ''
    }.`,
  );
}

main();
