import {parseTag, buildWarnTag} from '../../src/utils/tags';
import {TAG_REF, TAG_REFLINK} from '../../src/constants';
import {ago} from '../../App';

describe('parseTag', () => {
  test('reference stroke', () => {
    expect(parseTag(TAG_REF + 'sym_a:ref_b')).toEqual({kind: 'ref', id: 'sym_a', refId: 'ref_b'});
  });
  test('reference link', () => {
    expect(parseTag(TAG_REFLINK + 'sym_a:ref_b')).toEqual({kind: 'reflink', id: 'sym_a', refId: 'ref_b'});
  });
  test('warning marker round-trips', () => {
    expect(parseTag(buildWarnTag('sym_a', 'ref_b'))).toEqual({kind: 'warn', id: 'sym_a', refId: 'ref_b'});
  });
  test('old report-page tags (removed feature) are ignored', () => {
    expect(parseTag('TD_REPORT:')).toEqual({kind: 'unknown'});
    expect(parseTag('TD_UREPORT:')).toEqual({kind: 'unknown'});
  });
  test('missing or foreign userData is ignored', () => {
    expect(parseTag(undefined as any)).toEqual({kind: 'unknown'});
    expect(parseTag('something else')).toEqual({kind: 'unknown'});
  });
});

describe('ago (REQ-250)', () => {
  const now = Date.now();
  test.each([
    [10_000, 'just now'],
    [5 * 60_000, '5 min ago'],
    [3 * 3_600_000, '3 h ago'],
    [2 * 86_400_000, '2 day(s) ago'],
  ])('%i ms ago → %s', (ms, text) => {
    expect(ago(now - ms)).toBe(text);
  });
});
