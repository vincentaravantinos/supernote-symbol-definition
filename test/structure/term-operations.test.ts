// Verification argument "Term Operations" (CR-054, REQ-350/370): every
// lasso action goes through one button, and its choice pop-up lists only
// what classify() decided. So classify's automated tests cover every kind
// of selection, and one manual case covers the pop-up itself. These fail
// if a second lasso button appears or the pop-up gets its options elsewhere.
import * as fs from 'fs';
import * as path from 'path';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');

test('index.js registers exactly one lasso-toolbar button (REQ-350)', () => {
  expect(read('index.js').match(/registerButton\(2,/g) ?? []).toHaveLength(1);
});

test('index.js registers exactly one toolbar button (REQ-460)', () => {
  expect(read('index.js').match(/registerButton\(1,/g) ?? []).toHaveLength(1);
});

test("the choice pop-up is only opened with classify's operations", () => {
  const calls = read('src/index.ts').match(/openChoice\([^)]*\)/g) ?? [];
  expect(calls).toEqual(['openChoice(c.ops)']);
  expect(read('src/index.ts')).toMatch(/const c = classify\(/);
});
