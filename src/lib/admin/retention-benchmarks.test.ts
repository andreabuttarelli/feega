import { describe, expect, it } from 'vitest';
import { cohortAverage, curveShape, dailyRows, gradeRate, noFitYet, shapeOf, targetRows, TARGETS } from './retention-benchmarks';

const cohort = (installs: number, rates: (number | null)[]) => ({ week: '2026-11-02', installs, cells: rates.map((rate, index) => ({ week: index + 1, rate })) });

describe('grade', () => {
  const [w1, w4] = TARGETS;

  it('is below under the good band', () => {
    expect(gradeRate(19, w1)).toBe('below');
    expect(gradeRate(9, w4)).toBe('below');
  });

  it('is good from the start of the band up to and including the great line', () => {
    expect(gradeRate(20, w1)).toBe('good');
    expect(gradeRate(35, w1)).toBe('good');
    expect(gradeRate(40, w1)).toBe('good');
    expect(gradeRate(10, w4)).toBe('good');
  });

  it('is great above the great line', () => {
    expect(gradeRate(41, w1)).toBe('great');
    expect(gradeRate(21, w4)).toBe('great');
  });
});

describe('cohort average', () => {
  it('weights each cohort by its installs', () => {
    expect(cohortAverage([cohort(30, [10]), cohort(10, [50])], 1)).toBe(20);
  });

  it('leaves out cohorts too young for the column', () => {
    expect(cohortAverage([cohort(10, [40, 20, null, null]), cohort(10, [20, null, null, null])], 2)).toBe(20);
  });

  it('has no average when no cohort is old enough', () => {
    expect(cohortAverage([cohort(10, [null])], 1)).toBeNull();
    expect(cohortAverage([], 1)).toBeNull();
  });
});

describe('curve shape', () => {
  it('flattens when week 4 loses less than a fifth of week 3', () => {
    expect(curveShape(20, 17)).toBe('flattening');
    expect(curveShape(20, 20)).toBe('flattening');
    expect(curveShape(20, 25)).toBe('flattening');
  });

  it('is still falling at a fifth or more', () => {
    expect(curveShape(20, 16)).toBe('still falling');
    expect(curveShape(20, 5)).toBe('still falling');
  });

  it('is unknown without both weeks', () => {
    expect(curveShape(null, 5)).toBeNull();
    expect(curveShape(5, null)).toBeNull();
    expect(curveShape(0, 0)).toBeNull();
  });

  it('reads week 3 and week 4 from the cohorts', () => {
    expect(shapeOf([cohort(10, [40, 30, 20, 17])])).toBe('flattening');
    expect(shapeOf([cohort(10, [40, 30, 20, 10])])).toBe('still falling');
    expect(shapeOf([cohort(10, [40, 30, null, null])])).toBeNull();
  });
});

describe('target rows', () => {
  it('puts our week averages next to the bands with a grade', () => {
    const rows = targetRows([cohort(10, [25, 18, 15, 12])]);

    expect(rows.map((row) => [row.label, row.ours, row.grade])).toEqual([
      ['Week 1', 25, 'good'],
      ['Week 4', 12, 'good']
    ]);
    expect(rows[0].good).toBe('20-30%');
    expect(rows[0].great).toBe('over 40%');
  });

  it('has no grade without data', () => {
    expect(targetRows([])[0]).toMatchObject({ ours: null, grade: null });
  });
});

describe('daily rows', () => {
  const daily = Array.from({ length: 30 }, (_, index) => ({ day: index + 1, eligible: index < 10 ? 10 : 0, retained: 1, rate: 30 - index }));

  it('reads our value for the matching day', () => {
    const d7 = dailyRows(daily).find((row) => row.label === 'D7' && row.source === 'Amplitude');

    expect(d7?.ours).toBe('24%');
    expect(d7?.reference).toBe('Median 2%, top 25% 5.6%, top 10% 12%');
  });

  it('says there is not enough history when the day has no eligible installs', () => {
    expect(dailyRows(daily).find((row) => row.label === 'Month 1')?.ours).toBe('Not enough history yet');
  });

  it('covers Amplitude, Pendo and the composite', () => {
    expect(new Set(dailyRows(daily).map((row) => row.source))).toEqual(new Set(['Amplitude', 'Pendo B2B', 'SaaS composite']));
  });
});

describe('product fit', () => {
  it('is not there yet under 12% on day 30 with the curve still falling', () => {
    expect(noFitYet(8, 'still falling')).toBe(true);
  });

  it('is not flagged when the curve flattens or day 30 is healthy', () => {
    expect(noFitYet(8, 'flattening')).toBe(false);
    expect(noFitYet(15, 'still falling')).toBe(false);
    expect(noFitYet(null, 'still falling')).toBe(false);
  });
});
