// Structure checks: automated inspections that the code still has the
// shape the verification arguments in DECISIONS.md rely on. If one fails,
// the argument no longer holds — fix the code or re-verify manually.
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '../..');

function sources(): Array<{file: string; text: string}> {
  const out: Array<{file: string; text: string}> = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e.name)) out.push({file: path.relative(ROOT, p), text: fs.readFileSync(p, 'utf8')});
    }
  };
  walk(path.join(ROOT, 'src'));
  out.push({file: 'App.tsx', text: fs.readFileSync(path.join(ROOT, 'App.tsx'), 'utf8')});
  return out;
}

function callSites(pattern: RegExp): string[] {
  return sources().flatMap(({file, text}) => {
    const n = (text.match(pattern) ?? []).length;
    return n ? [`${file}×${n}`] : [];
  });
}

// "Result lists" argument: both lists reach the user only through
// showResultList (index.ts), which is the only caller of openResults.
test('only showResultList opens a result list', () => {
  expect(callSites(/\bopenResults\(/g)).toEqual(['src/index.ts×1', 'src/logic/pickerBridge.ts×1']);
  const idx = sources().find(s => s.file === 'src/index.ts')!.text;
  const fn = idx.slice(idx.indexOf('async function showResultList('));
  expect(fn.slice(0, fn.indexOf('\n}\n')).includes('openResults(')).toBe(true);
});

// …and only ResultsView renders them (App.tsx's 'results' mode).
test('only ResultsView renders a result list', () => {
  expect(callSites(/<ResultsView\b/g)).toEqual(['App.tsx×1']);
});

// "Duplicate refusal" argument: one wording, built in one place.
test('only duplicateCopiesRefusal words the duplicate-copies refusal', () => {
  expect(callSites(/more than one physical copy/g)).toEqual(['src/logic/refusals.ts×1']);
});

// CR-060 (REQ-164): Repair terms restores previews through repairPreviews,
// which captures only via the shared captureLassoPreview (Rename's path).
test('Repair terms restores previews via repairPreviews → captureLassoPreview', () => {
  const idx = sources().find(s => s.file === 'src/index.ts')!.text;
  const fn = idx.slice(idx.indexOf('export async function handleRepairButton('));
  expect(fn.slice(0, fn.indexOf('\n}\n')).includes('repairPreviews(')).toBe(true);
  const pr = sources().find(s => s.file === 'src/logic/previewRepair.ts')!.text;
  expect(pr.includes('captureLassoPreview(')).toBe(true);
  expect(pr.includes('generateLassoPreview')).toBe(false);
});
