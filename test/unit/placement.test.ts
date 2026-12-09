// REQ-049/163: the extra shift that brings a box fully inside the page.
import {shiftIntoPage} from '../../src/utils/placement';

const page = {maxX: 1000, maxY: 2000};

test('a box already inside needs no shift', () => {
  expect(shiftIntoPage({minX: 10, minY: 10, maxX: 100, maxY: 100}, page)).toEqual({x: 0, y: 0});
});

test('a box past an edge is shifted back by exactly the overhang', () => {
  expect(shiftIntoPage({minX: -50, minY: 1900, maxX: 50, maxY: 2100}, page)).toEqual({x: 50, y: -100});
});

test('a box entirely off the page comes back to the nearest edge', () => {
  expect(shiftIntoPage({minX: 100, minY: -3750, maxX: 300, maxY: -2261}, page)).toEqual({x: 0, y: 3750});
});

test('a box larger than the page is aligned to its start', () => {
  expect(shiftIntoPage({minX: -10, minY: 0, maxX: 1500, maxY: 10}, page)).toEqual({x: 10, y: 0});
});
