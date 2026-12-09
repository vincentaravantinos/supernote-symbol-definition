// CR-054: which operations a lassoed selection offers (REQ-400–450).
import {classify} from '../../src/logic/termOperations';
import {buildDefTag, buildDefmTag, buildDefMarkTag, buildDefContentTag, buildRefTag} from '../../src/utils/tags';
import {ELEMENT_TYPES} from '../../src/constants';

const S = (userData = '') => ({type: ELEMENT_TYPES.STROKE, userData});
const MARK = (id: string) => ({type: ELEMENT_TYPES.TEXT, userData: buildDefMarkTag(id)});
const own = (id: string, n: number) => [S(buildDefTag(id)), ...Array.from({length: n - 1}, () => S(buildDefmTag(id)))];
const def = (id: string, n: number) => Array.from({length: n}, () => S(buildDefContentTag(id)));

// Page: term T (3 own strokes, marker, 2 definition strokes).
const page = [...own('T', 3), MARK('T'), ...def('T', 2)];
const live = new Set(['T']);
const ops = (sel: any[], pg = page) => {
  const r: any = classify(sel, pg, live);
  return r.kind === 'term' ? r.ops.map((o: any) => o.label) : r.kind;
};

test('REQ-400: plain handwriting → define', () => {
  expect(ops([S(), S()])).toBe('define');
});

test('REQ-142: ink of a term that no longer exists counts as plain → define', () => {
  expect((classify([S(buildDefTag('GONE')), S()], page, live) as any).kind).toBe('define');
});

test('REQ-410: the marker alone, term without definition → find usages only', () => {
  const noDefPage = [...own('T', 3), MARK('T')];
  expect(ops([MARK('T')], noDefPage)).toEqual(['Find usages']);
});

test('REQ-410/423: own ink without marker, nothing else → keep-only redefine, find usages', () => {
  expect(ops(own('T', 3))).toEqual(['Redefine (keep only selected strokes)', 'Find usages']);
});

test('REQ-420: own ink + new ink, no marker → redefine, find usages', () => {
  expect(ops([...own('T', 3), S()])).toEqual(['Redefine term', 'Find usages']);
});

test('REQ-423/426: marker + some of the own ink, no new ink → keep-only redefine, labelled', () => {
  expect(ops([MARK('T'), ...own('T', 2)])).toEqual(['Redefine (keep only selected strokes)', 'Detach definition', 'Find usages']);
});

test('REQ-423: a stroke erased by hand first, the rest + marker → keep-only redefine (B-083)', () => {
  const erasedPage = [...own('T', 1), MARK('T')]; // the term had 2 strokes; one erased by hand
  expect(ops([MARK('T'), ...own('T', 1)], erasedPage)).toEqual(['Redefine (keep only selected strokes)', 'Find usages']);
});

test('REQ-420/430: marker + new ink → redefine, assign, find usages', () => {
  expect(ops([MARK('T'), S()])).toEqual(['Redefine term', 'Assign definition', 'Find usages']);
});

test('REQ-433: marker + part of the definition → assign, find usages', () => {
  expect(ops([MARK('T'), ...def('T', 1)])).toEqual(['Assign definition', 'Find usages']);
});

test('REQ-440: marker alone, term with a definition → detach, find usages', () => {
  expect(ops([MARK('T')])).toEqual(['Detach definition', 'Find usages']);
});

test('REQ-423: all of the own ink + marker, no new ink → keep-only redefine too', () => {
  expect(ops([MARK('T'), ...own('T', 3)])).toEqual(['Redefine (keep only selected strokes)', 'Detach definition', 'Find usages']);
});

test('REQ-450: references only → the recover / live-reference path', () => {
  expect(ops([S(buildRefTag('X', 'r1'))])).toBe('references');
});

test('REQ-118: two live terms → refused', () => {
  const two = new Set(['T', 'U']);
  expect((classify([MARK('T'), MARK('U')], page, two) as any).kind).toBe('refusal');
});
