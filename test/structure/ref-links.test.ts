// Verification argument "one link writer" (CR-058): every reference link
// is written by refLinks.linkReferences — so its quirk handling and
// verification, tested on every path in test/actions/ref-links.test.ts,
// apply everywhere. Fails if a path builds links on its own again.
import * as fs from 'fs';
import * as path from 'path';

function sources(dir: string): string[] {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(d =>
    d.isDirectory() ? sources(path.join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [path.join(dir, d.name)] : []);
}
const root = path.join(__dirname, '../..');
const uses = (re: RegExp) => [...sources(path.join(root, 'src')), path.join(root, 'App.tsx')]
  .filter(f => re.test(fs.readFileSync(f, 'utf8')))
  .map(f => path.relative(root, f)).sort();

test('only refLinks.ts builds reference links', () => {
  expect(uses(/buildStrokeLinkEl\(/)).toEqual(['src/logic/refLinks.ts', 'src/utils/strokeLink.ts']);
});

test('only strokeLink.ts creates link elements', () => {
  expect(uses(/createElement\(ELEMENT_TYPES\.LINK\)/)).toEqual(['src/utils/strokeLink.ts']);
});

// B-086: reloadFile can hang forever — every call goes through reloadNote's
// time limit.
test('only reload.ts calls reloadFile', () => {
  expect(uses(/PluginCommAPI\.reloadFile\(/)).toEqual(['src/logic/reload.ts']);
});

// SDK_DOC.md §6: JS timers don't fire while the tablet is idle — a timed
// pause in the page-arrival loop stalled it until the next touch (CR-059,
// s1r28). The fake can't model idle timers; this pins the loop instead.
test('the page-arrival loop has no timer', () => {
  const src = fs.readFileSync(path.join(root, 'src/logic/highlightManager.ts'), 'utf8');
  const body = src.slice(src.indexOf('async function pollForPage('), src.indexOf('\n}\n', src.indexOf('async function pollForPage(')));
  expect(body).not.toMatch(/setTimeout/);
});
