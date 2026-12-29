import type { Size } from '../deck/crop';

export const SWIPES_TALLEST = 1000;
const LANDSCAPE_SLIMNESS = 0.53;

export function swipesWidth({ width, height }: Size, column: number): number {
  if (height >= width) {
    return column;
  }

  return Math.min(column, Math.round(Math.min(height, SWIPES_TALLEST) * LANDSCAPE_SLIMNESS));
}

export function wholeRows(room: number, row: number): number {
  return Math.max(1, Math.floor(room / row)) * row;
}
