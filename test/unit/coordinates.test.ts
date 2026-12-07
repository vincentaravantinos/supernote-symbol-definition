import {strokesBoundingBoxEMR, emrBboxToScreenRect} from '../../src/utils/elementSerializer';
import {SerializedStroke} from '../../src/model/types';

const PAGE = {width: 1404, height: 1872};

function stroke(points: Array<{x: number; y: number}>, srcMaxX: number, srcMaxY: number): SerializedStroke {
  return {thickness: 2, layerNum: 0, penColor: 0, penType: 10, srcMaxX, srcMaxY, points, pressures: points.map(() => 1000)};
}

function expectRect(r: any, e: {left: number; top: number; right: number; bottom: number}) {
  for (const k of ['left', 'top', 'right', 'bottom'] as const) expect(Math.abs(r[k] - e[k])).toBeLessThanOrEqual(1);
}

// B-077 on-device data: a reference whose strokes carry another device's
// scale (20967x15725). The user's finger tap on the ink was ~(715,507);
// the correct outline contains it.
test('foreign-scale stroke lands where the tablet draws it', () => {
  const bbox = strokesBoundingBoxEMR([stroke([{x: 4625, y: 6735}, {x: 5977, y: 9362}], 20967, 15725)], PAGE)!;
  const r = emrBboxToScreenRect(bbox, PAGE, 0);
  expectRect(r, {left: 568, top: 413, right: 802, bottom: 533});
});

test('native-scale stroke converts the same as before', () => {
  const bbox = strokesBoundingBoxEMR([stroke([{x: 0, y: 0}, {x: 15819, y: 11864}], 15819, 11864)], PAGE)!;
  expectRect(emrBboxToScreenRect(bbox, PAGE, 0), {left: 0, top: 0, right: 1403, bottom: 1871});
});

test('padding grows the outline on every side', () => {
  const bbox = strokesBoundingBoxEMR([stroke([{x: 5000, y: 5000}, {x: 6000, y: 6000}], 15819, 11864)], PAGE)!;
  const tight = emrBboxToScreenRect(bbox, PAGE, 0);
  const padded = emrBboxToScreenRect(bbox, PAGE, 300);
  expect(padded.left).toBeLessThan(tight.left);
  expect(padded.right).toBeGreaterThan(tight.right);
  expect(padded.top).toBeLessThan(tight.top);
  expect(padded.bottom).toBeGreaterThan(tight.bottom);
});
