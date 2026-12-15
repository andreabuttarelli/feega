import { describe, expect, it } from 'vitest';
import { Population, stickinessRows } from './stickiness';

describe('stickiness rows', () => {
  it('turns active counts into DAU/MAU and WAU/MAU, graded against dev tool bands', () => {
    const rows = stickinessRows([
      { population: Population.Any, dau: 23, wau: 150, mau: 439 },
      { population: Population.Edit, dau: 5.1, wau: 33, mau: 84 }
    ]);

    expect(rows.map((r) => [r.label, r.dauMau, r.wauMau, r.grade])).toEqual([
      ['Any activity', 5.2, 34.2, 'below'],
      ['Edited code', 6.1, 39.3, 'below']
    ]);
  });

  it('no monthly users gives no ratio', () => {
    expect(stickinessRows([{ population: Population.Edit, dau: 0, wau: 0, mau: 0 }])[0]).toMatchObject({ dauMau: null, wauMau: null, grade: null });
  });
});
