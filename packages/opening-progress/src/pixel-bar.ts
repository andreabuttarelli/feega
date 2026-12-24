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

export const BAND_COLUMNS_PER_SECOND = 22;
export const BAND_WIDTH = 2;
export const BAND_LOOP_MS = (COLUMNS / BAND_COLUMNS_PER_SECOND) * 1000;

const SLOT_EDGE = 1e-6;

export const litBy = (column: number, head: number): boolean => (((column - head) % COLUMNS) + COLUMNS) % COLUMNS < BAND_WIDTH;

export type Curve = { input: number[]; output: number[] };

export function bandCurve(column: number): Curve {
  const input: number[] = [];
  const output: number[] = [];

  for (let head = 0; head < COLUMNS; head += 1) {
    const value = litBy(column, head) ? 1 : 0;
    if (output[output.length - 1] === value) {
      input[input.length - 1] = (head + 1) / COLUMNS - SLOT_EDGE;
      continue;
    }

    input.push(head / COLUMNS, (head + 1) / COLUMNS - SLOT_EDGE);
    output.push(value, value);
  }

  input[input.length - 1] = 1;

  return { input, output };
}
