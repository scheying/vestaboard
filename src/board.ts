/**
 * Board geometry. A Vestaboard Note is 3x15 (45 characters); the flagship is
 * 6x22 (132). Anything wider than the board is silently cut off by the API,
 * so messages are trimmed here where it's visible instead.
 */
export interface Geometry {
  rows: number;
  cols: number;
}

export function geometryOf(env: {
  BOARD_ROWS: string;
  BOARD_COLS: string;
}): Geometry {
  return { rows: Number(env.BOARD_ROWS), cols: Number(env.BOARD_COLS) };
}

/** Truncate to the board's grid, dropping lines that don't fit. */
export function fitLines(lines: string[], geo: Geometry): string {
  return lines
    .filter((line) => line.length > 0)
    .slice(0, geo.rows)
    .map((line) => line.slice(0, geo.cols))
    .join('\n');
}
