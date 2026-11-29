import type { Rect } from '../shared/model.js';

/** Snap distance in percent of the card. */
export const snapThreshold = 1;

export type SnapLines = { x: number[]; y: number[] };
export type SnapCorner = 'nw' | 'ne' | 'sw' | 'se';

const cardLines = [0, 50, 100];

function targetLines(others: readonly Rect[], axis: 'x' | 'y') {
  const lines = [...cardLines];
  for (const r of others) {
    const start = axis === 'x' ? r.x : r.y;
    const size = axis === 'x' ? r.w : r.h;
    lines.push(start, start + size / 2, start + size);
  }
  return lines;
}

/** Smallest shift that brings one of `edges` onto one of `lines`, within the threshold. */
function bestShift(edges: readonly number[], lines: readonly number[], threshold: number) {
  let best: { shift: number; line: number } | undefined;
  for (const edge of edges) {
    for (const line of lines) {
      const shift = line - edge;
      if (Math.abs(shift) <= threshold && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { shift, line };
    }
  }
  return best;
}

function hitLines(edges: readonly number[], lines: readonly number[]) {
  const eps = 1e-6;
  return [...new Set(lines.filter(line => edges.some(edge => Math.abs(edge - line) < eps)))];
}

/** Snaps the left, center and right (top, middle, bottom) of a moved rect to the card and to other elements. */
export function snapMove(rect: Rect, others: readonly Rect[], threshold = snapThreshold): { rect: Rect; lines: SnapLines } {
  const xs = targetLines(others, 'x');
  const ys = targetLines(others, 'y');
  const sx = bestShift([rect.x, rect.x + rect.w / 2, rect.x + rect.w], xs, threshold);
  const sy = bestShift([rect.y, rect.y + rect.h / 2, rect.y + rect.h], ys, threshold);
  const next = { ...rect, x: rect.x + (sx?.shift ?? 0), y: rect.y + (sy?.shift ?? 0) };
  return { rect: next, lines: {
    x: hitLines([next.x, next.x + next.w / 2, next.x + next.w], xs),
    y: hitLines([next.y, next.y + next.h / 2, next.y + next.h], ys)
  } };
}

/** Snaps only the two edges a corner drag is moving; the opposite edges stay fixed. */
export function snapResize(rect: Rect, corner: SnapCorner, others: readonly Rect[], threshold = snapThreshold): { rect: Rect; lines: SnapLines } {
  const xs = targetLines(others, 'x');
  const ys = targetLines(others, 'y');
  const east = corner === 'ne' || corner === 'se';
  const south = corner === 'sw' || corner === 'se';
  const sx = bestShift([east ? rect.x + rect.w : rect.x], xs, threshold);
  const sy = bestShift([south ? rect.y + rect.h : rect.y], ys, threshold);
  let { x, y, w, h } = rect;
  if (sx) { if (east) w += sx.shift; else { x += sx.shift; w -= sx.shift; } }
  if (sy) { if (south) h += sy.shift; else { y += sy.shift; h -= sy.shift; } }
  const next = { x, y, w, h };
  return { rect: next, lines: {
    x: hitLines([east ? x + w : x], xs),
    y: hitLines([south ? y + h : y], ys)
  } };
}
