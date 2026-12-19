import { describe, expect, it } from 'vitest';
import { CloudInterval } from './prices';
import { bandLines, editorsTotal } from './bands';

describe('editor bands, monthly', () => {
  it.each([
    [1, 0],
    [2, 15],
    [3, 30],
    [4, 43],
    [10, 121],
    [11, 132],
    [12, 143],
    [25, 286],
    [26, 295]
  ])('%i editors cost %i a month', (editors, total) => {
    expect(editorsTotal(editors, CloudInterval.Monthly)).toBe(total);
  });

  it('12 editors split into one line per band they reach', () => {
    expect(bandLines(12, CloudInterval.Monthly)).toEqual([
      { first: 1, last: 1, count: 1, perEditor: 0, subtotal: 0 },
      { first: 2, last: 3, count: 2, perEditor: 15, subtotal: 30 },
      { first: 4, last: 10, count: 7, perEditor: 13, subtotal: 91 },
      { first: 11, last: 25, count: 2, perEditor: 11, subtotal: 22 }
    ]);
  });

  it('a solo editor has only the free line', () => {
    expect(bandLines(1, CloudInterval.Monthly)).toEqual([{ first: 1, last: 1, count: 1, perEditor: 0, subtotal: 0 }]);
  });
});

describe('editor bands, annual', () => {
  it('takes 20% off every band, per year', () => {
    expect(bandLines(12, CloudInterval.Annual).map((line) => line.perEditor)).toEqual([0, 144, 124.8, 105.6]);
  });

  it('12 editors cost 20% less than twelve monthly payments', () => {
    expect(editorsTotal(12, CloudInterval.Annual)).toBeCloseTo(143 * 12 * 0.8, 6);
  });
});
