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
// which captures only via the shared captureTermPreview.
test('Repair terms restores previews via repairPreviews → captureTermPreview', () => {
  const idx = sources().find(s => s.file === 'src/index.ts')!.text;
  const fn = idx.slice(idx.indexOf('export async function handleRepairButton('));
  expect(fn.slice(0, fn.indexOf('\n}\n')).includes('repairPreviews(')).toBe(true);
  const pr = sources().find(s => s.file === 'src/logic/previewRepair.ts')!.text;
  expect(pr.includes('captureTermPreview(')).toBe(true);
  expect(pr.includes('generateLassoPreview')).toBe(false);
});

// B-090: a term's preview is re-captured from its own strokes in one place
// (TC-008 checks it by hand on redefine; recover and Repair share it).
test('redefine, recover and Repair capture a term preview via captureTermPreview', () => {
  for (const f of ['src/logic/renameAction.ts', 'src/logic/recoverOrphanAction.ts', 'src/logic/previewRepair.ts']) {
    expect({f, shared: sources().find(s => s.file === f)!.text.includes('captureTermPreview(')}).toEqual({f, shared: true});
  }
  // The plugin's own lasso-and-check is reached only from there — and from
  // redefine on another page, where the term's page isn't shown.
  expect(callSites(/\bcaptureLassoPreview\(/g).filter(c => !c.startsWith('src/utils/elementSerializer.ts')))
    .toEqual(['src/logic/renameAction.ts×1', 'src/logic/termPreview.ts×1']);
});

// B-093 (REQ-052): every orphan marker goes through markOrphansOnPage —
// one ink resolver, one tag-based "already marked" check.
test('every orphan-marking path places its ⚠ via markOrphansOnPage', () => {
  expect(callSites(/\binsertWarnText\(/g)).toEqual(['src/logic/orphanWarning.ts×2']); // definition + one call
  const ow = sources().find(s => s.file === 'src/logic/orphanWarning.ts')!.text;
  const body = (name: string) => { const f = ow.slice(ow.indexOf(`async function ${name}(`)); return f.slice(0, f.indexOf('\n}\n')); };
  for (const fn of ['markOrphanInstance', 'checkOrphanedRefs']) {
    expect({fn, shared: body(fn).includes('markOrphansOnPage(')}).toEqual({fn, shared: true});
  }
  expect(body('markOrphansOnPage').includes('insertWarnText(')).toBe(true);
  expect(callSites(/WARN_PROXIMITY_PX/g)).toEqual([]);
});
