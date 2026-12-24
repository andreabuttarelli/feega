import { describe, expect, it } from 'vitest';
import { BAND_COLUMNS_PER_SECOND, BAND_LOOP_MS, COLUMNS, Cell, PIXELS, ROWS, bandCurve, cellOf, litBy } from './pixel-bar';

const valueAt = (curve: { input: number[]; output: number[] }, at: number): number => {
  const next = curve.input.findIndex((point) => point >= at);
  if (next <= 0) {
    return curve.output[Math.max(0, next)];
  }

  const span = curve.input[next] - curve.input[next - 1];
  const share = (at - curve.input[next - 1]) / span;

  return curve.output[next - 1] + (curve.output[next] - curve.output[next - 1]) * share;
};

describe('the cell grid', () => {
  it('has 34 columns by 3 rows', () => {
    expect(COLUMNS).toBe(34);
    expect(ROWS).toBe(3);
    expect(PIXELS).toHaveLength(102);
  });

  it('is empty at zero and full at one', () => {
    expect(PIXELS.every((pixel) => cellOf(pixel, 0) === Cell.Off)).toBe(true);
    expect(PIXELS.every((pixel) => cellOf(pixel, 1.2) === Cell.Full)).toBe(true);
  });

  it('dithers the front edge, each row a little behind the one above', () => {
    const edge = (row: number) => PIXELS.filter((pixel) => pixel.row === row && cellOf(pixel, 0.5) === Cell.Full).length;

    expect(edge(0)).toBeGreaterThanOrEqual(edge(1));
    expect(edge(1)).toBeGreaterThanOrEqual(edge(2));
  });
});

describe('the travelling light band', () => {
  it('lights two columns at a time', () => {
    const lit = Array.from({ length: COLUMNS }, (_, column) => litBy(column, 10)).filter(Boolean);

    expect(lit).toHaveLength(2);
  });

  it('wraps from the last column to the first', () => {
    expect(litBy(0, COLUMNS - 1)).toBe(true);
    expect(litBy(COLUMNS - 1, COLUMNS - 1)).toBe(true);
  });

  it('crosses the bar in one loop', () => {
    expect(BAND_LOOP_MS).toBeCloseTo((COLUMNS / BAND_COLUMNS_PER_SECOND) * 1000, 5);
  });

  it('has, for each column, a curve over the loop that matches litBy', () => {
    for (let column = 0; column < COLUMNS; column += 1) {
      const curve = bandCurve(column);

      for (let head = 0; head < COLUMNS; head += 1) {
        const middle = (head + 0.5) / COLUMNS;

        expect(valueAt(curve, middle), `column ${column} head ${head}`).toBe(litBy(column, head) ? 1 : 0);
      }
    }
  });

  it('keeps every curve strictly increasing so it can drive an interpolation', () => {
    for (let column = 0; column < COLUMNS; column += 1) {
      const { input } = bandCurve(column);

      expect(input.every((point, at) => at === 0 || point > input[at - 1])).toBe(true);
      expect(input[0]).toBe(0);
      expect(input[input.length - 1]).toBe(1);
    }
  });
});
