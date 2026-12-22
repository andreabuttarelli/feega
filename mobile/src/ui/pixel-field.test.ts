import { describe, expect, it } from 'vitest';
import { pixelsOf } from './pixel-field';

const spec = { seed: 7, cols: 14, rows: 12, fade: 1.6 };

describe('pixelsOf', () => {
  it('draws the same field for the same seed', () => {
    expect(pixelsOf(spec)).toEqual(pixelsOf(spec));
  });

  it('is denser at the top and empty by the last row', () => {
    const cells = pixelsOf(spec);
    const inRows = (from: number, to: number) => cells.filter((cell) => cell.row >= from && cell.row < to).length;

    expect(inRows(0, 4)).toBeGreaterThan(inRows(8, 12));
    expect(cells.filter((cell) => cell.row === spec.rows - 1).length).toBeLessThanOrEqual(1);
  });
});
