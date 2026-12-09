// REQ-049/163: the smallest extra shift that brings a box (EMR units) fully
// inside the page; a box larger than the page is aligned to its start.
export interface Box { minX: number; minY: number; maxX: number; maxY: number }

function axis(min: number, max: number, limit: number): number {
  if (max - min > limit || min < 0) return -min;
  if (max > limit) return limit - max;
  return 0;
}

export function shiftIntoPage(b: Box, page: {maxX: number; maxY: number}): {x: number; y: number} {
  return {x: axis(b.minX, b.maxX, page.maxX), y: axis(b.minY, b.maxY, page.maxY)};
}

export const isInsidePage = (b: Box, page: {maxX: number; maxY: number}): boolean =>
  b.minX >= 0 && b.minY >= 0 && b.maxX <= page.maxX && b.maxY <= page.maxY;
