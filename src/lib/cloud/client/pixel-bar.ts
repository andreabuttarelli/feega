export enum Cell {
  Full = 'full',
  Mid = 'mid',
  Low = 'low',
  Off = 'off'
}

export const COLUMNS = 34;
export const ROWS = 3;

const ROW_SHIFT = [0, 2, 1];
const ROW_LAG = 0.33;
const FULL_AT = 1;
const MID_AT = 0.5;

export type PixelCell = { column: number; row: number; key: number };

export const PIXELS: PixelCell[] = Array.from({ length: COLUMNS * ROWS }, (_, key) => ({ key, column: key % COLUMNS, row: Math.floor(key / COLUMNS) }));

export function cellOf({ column, row }: PixelCell, fraction: number): Cell {
  const reach = fraction * COLUMNS - column - ROW_SHIFT[row] * ROW_LAG;
  if (reach > FULL_AT) {
    return Cell.Full;
  }

  return reach > MID_AT ? Cell.Mid : reach > 0 ? Cell.Low : Cell.Off;
}
