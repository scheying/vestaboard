import { BLANK, encodeText } from './charcodes';
import type { Geometry } from './board';

export type Grid = number[][];

export function blankGrid(geo: Geometry): Grid {
  return Array.from({ length: geo.rows }, () =>
    Array.from({ length: geo.cols }, () => BLANK),
  );
}

/**
 * Write text into a row, centred between `from` and `to` (inclusive).
 * Anything longer than the span is truncated rather than wrapped — the board
 * would otherwise clip it invisibly.
 */
export function writeCentered(
  grid: Grid,
  row: number,
  text: string,
  from: number,
  to: number,
): void {
  if (row < 0 || row >= grid.length) return;

  const span = to - from + 1;
  const codes = encodeText(text).slice(0, span);
  const offset = from + Math.floor((span - codes.length) / 2);

  codes.forEach((code, i) => {
    grid[row][offset + i] = code;
  });
}

/** Paint a full-height column — used for the colour stripes down each edge. */
export function fillColumn(grid: Grid, col: number, code: number): void {
  for (const row of grid) {
    if (col >= 0 && col < row.length) row[col] = code;
  }
}
