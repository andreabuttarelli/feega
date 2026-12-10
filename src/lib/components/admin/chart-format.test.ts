import { describe, expect, it } from 'vitest';
import { cohortCellText, errorsTip, retentionTip, seriesText, xLabel } from './chart-format';

describe('x label', () => {
  it('spells a day in full', () => {
    expect(xLabel('day', '2026-12-01', false)).toBe('Tue 1 Dec 2026');
  });

  it('names a week by its first day', () => {
    expect(xLabel('week', '2026-11-24', false)).toBe('Week of 24 Nov');
  });

  it('marks a week still in progress as partial', () => {
    expect(xLabel('week', '2026-11-30', true)).toBe('Week of 30 Nov, partial');
  });

  it('reads a minute offset as time ago', () => {
    expect(xLabel('minute', '-29m', false)).toBe('29 minutes ago');
    expect(xLabel('minute', '-1m', false)).toBe('1 minute ago');
    expect(xLabel('minute', '-0m', false)).toBe('This minute');
  });

  it('keeps an unreadable label as it is', () => {
    expect(xLabel('day', 'soon', false)).toBe('soon');
  });
});

describe('series text', () => {
  it('groups thousands in a count', () => {
    expect(seriesText('count', 12345)).toBe('12,345');
  });

  it('adds the percent sign', () => {
    expect(seriesText('percent', 42)).toBe('42%');
  });

  it('formats cents in the given currency', () => {
    expect(seriesText('money', 1250, 'eur')).toBe('€12.50');
    expect(seriesText('money', 1000, 'usd')).toBe('$10');
  });

  it('writes a duration in the largest units that matter', () => {
    expect(seriesText('duration', 45)).toBe('45s');
    expect(seriesText('duration', 80)).toBe('1m 20s');
    expect(seriesText('duration', 3600)).toBe('1h');
  });
});

describe('retention tip', () => {
  it('shows the rate and the installs behind it', () => {
    expect(retentionTip({ day: 7, eligible: 40, retained: 10, rate: 25 })).toEqual({
      title: 'D7',
      rows: [
        { swatch: 'dot', label: 'Retained', value: '25%' },
        { swatch: 'none', label: 'Installs', value: '10 of 40' }
      ]
    });
  });
});

describe('errorsTip', () => {
  it('names the classes inside other under its row', () => {
    const day = { day: '2026-12-04', total: 5, byClass: { timeout: 2, other: 3 }, inOther: { rarer: 2, rare: 1 } };

    expect(errorsTip(day, ['timeout', 'other']).rows).toEqual([
      { swatch: 'none', label: 'timeout', value: '2' },
      { swatch: 'none', label: 'other', value: '3' },
      { swatch: 'none', label: '  rarer', value: '2' },
      { swatch: 'none', label: '  rare', value: '1' },
      { swatch: 'none', label: 'Total', value: '5' }
    ]);
  });
});

describe('cohort cell', () => {
  it('says the cohort week, the offset and the installs behind the rate', () => {
    expect(cohortCellText({ week: '2026-11-23', installs: 20 }, { week: 2, rate: 40 })).toBe('Cohort week 23 Nov, +2 weeks: 8 of 20 installs (40%)');
  });

  it('says +1 week in the singular', () => {
    expect(cohortCellText({ week: '2026-11-23', installs: 5 }, { week: 1, rate: 20 })).toBe('Cohort week 23 Nov, +1 week: 1 of 5 installs (20%)');
  });
});
