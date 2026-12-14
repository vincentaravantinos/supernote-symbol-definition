// B-080: a failed page read must not leave the page "loaded" with no tap
// areas — the next tap has to read it again.
import {freshWorld, defineTerm} from '../helpers/scenario';
import {ensurePageLoaded, hitTestDef} from '../../src/logic/refRectCache';
import {world} from '../fakes/snPluginLib';

beforeEach(() => freshWorld());

const anyDefHit = (page: number) => {
  for (let x = 0; x < 1404; x += 10) for (let y = 0; y < 1872; y += 10) if (hitTestDef(page, x, y)) return true;
  return false;
};

test('after a failed read, the next load reads the page again and finds the term', async () => {
  await defineTerm(0);
  world.failNextReads = 1;
  await ensurePageLoaded(world.currentFile, 0);
  expect(anyDefHit(0)).toBe(false);
  world.calls = [];
  await ensurePageLoaded(world.currentFile, 0);
  expect(world.calls).toContain('getElements:0');
  expect(anyDefHit(0)).toBe(true);
});

// B-094: a reference's tap area is exactly what its link covers — the
// reference ink plus its padding dot — so a tap the tablet follows as the
// link is also one the plugin recognizes. Reference value: the strokes the
// link itself lists (controlTrailNums), not the plugin's own grouping.
describe('a reference\'s tap area matches its link', () => {
  const {invalidateAllLoadedPages, hitTest} = require('../../src/logic/refRectCache');
  const {insertReference} = require('../helpers/scenario');
  const {parseTag} = require('../../src/utils/tags');
  const {serializeStroke, strokesBoundingBoxEMR, emrBboxToScreenRect, getPageSizeOrDefault} = require('../../src/utils/elementSerializer');

  const rectOf = async (page: number, els: any[]) => {
    const size = await getPageSizeOrDefault(world.currentFile, page);
    const ser = (await Promise.all(els.map(serializeStroke))).filter(Boolean);
    return emrBboxToScreenRect(strokesBoundingBoxEMR(ser, size)!, size, 300);
  };
  async function areas(page: number, symbolId: string) {
    const els = world.note().pages[page];
    const link = els.find((e: any) => parseTag(e.userData).kind === 'reflink' && parseTag(e.userData).id === symbolId);
    const nums: number[] = link.link.controlTrailNums;
    const linked = await rectOf(page, els.filter((e: any) => nums.includes(e.numInPage)));
    const ink = await rectOf(page, els.filter((e: any) => { const t = parseTag(e.userData); return t.kind === 'ref' && t.id === symbolId; }));
    return {linked, ink};
  }
  async function expectTapAreaMatchesLink(page: number, symbolId: string) {
    const {linked, ink} = await areas(page, symbolId);
    expect(linked.right).toBeGreaterThan(ink.right + 2);      // the padding really widens it
    const y = Math.round((linked.top + linked.bottom) / 2);
    await ensurePageLoaded(world.currentFile, page);
    expect(hitTest(page, ink.right + 1, y)).toBeTruthy();     // on the padding, off the ink
    expect(hitTest(page, linked.right, y)).toBeTruthy();      // link's own edge
    expect(hitTest(page, linked.right + 2, y)).toBeNull();    // nothing past the link
  }

  beforeEach(() => invalidateAllLoadedPages());

  test('read fresh from the page', async () => {
    const id = await defineTerm(0);
    await insertReference(2, id);
    invalidateAllLoadedPages();
    await expectTapAreaMatchesLink(2, id);
  });

  test('straight after inserting a reference on a page already read', async () => {
    const id = await defineTerm(0);
    await ensurePageLoaded(world.currentFile, 2);
    await insertReference(2, id);
    await expectTapAreaMatchesLink(2, id);
  });
});
