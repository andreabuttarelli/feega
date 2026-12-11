import { describe, expect, it } from 'vitest';
import { dailyPoints, deltaOf, periodOf, periodWindows, Period, Trend } from './traffic-header';

const FRIDAY = '2026-12-11';

describe('periodOf', () => {
  it('defaults to the last 7 days', () => {
    expect(periodOf(new URLSearchParams(''))).toBe(Period.Last7);
    expect(periodOf(new URLSearchParams('period=nope'))).toBe(Period.Last7);
  });

  it('reads the period from the URL', () => {
    expect(periodOf(new URLSearchParams('period=week'))).toBe(Period.ThisWeek);
    expect(periodOf(new URLSearchParams('period=30d'))).toBe(Period.Last30);
  });
});

describe('periodWindows', () => {
  it('compares the last 7 days with the 7 days before', () => {
    expect(periodWindows(Period.Last7, FRIDAY)).toEqual({
      current: { from: '2026-12-05', to: FRIDAY },
      previous: { from: '2026-11-28', to: '2026-12-04' }
    });
  });

  it('compares the last 30 days with the 30 days before', () => {
    const { current, previous } = periodWindows(Period.Last30, FRIDAY);

    expect(current).toEqual({ from: '2026-11-12', to: FRIDAY });
    expect(previous).toEqual({ from: '2026-10-13', to: '2026-11-11' });
  });

  it('runs this week from Monday to today and compares with the same days a week earlier', () => {
    expect(periodWindows(Period.ThisWeek, FRIDAY)).toEqual({
      current: { from: '2026-12-07', to: FRIDAY },
      previous: { from: '2026-11-30', to: '2026-12-04' }
    });
  });

  it('is one day long on a Monday', () => {
    const { current, previous } = periodWindows(Period.ThisWeek, '2026-12-07');

    expect(current).toEqual({ from: '2026-12-07', to: '2026-12-07' });
    expect(previous).toEqual({ from: '2026-11-30', to: '2026-11-30' });
  });

  it('starts on the previous Monday on a Sunday', () => {
    expect(periodWindows(Period.ThisWeek, '2026-12-13').current).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });
});

describe('deltaOf', () => {
  it('goes up when there is more traffic', () => {
    expect(deltaOf(150, 100)).toEqual({ percent: 50, trend: Trend.Up });
  });

  it('goes down when there is less', () => {
    expect(deltaOf(75, 100)).toEqual({ percent: -25, trend: Trend.Down });
  });

  it('is flat when nothing changed', () => {
    expect(deltaOf(100, 100)).toEqual({ percent: 0, trend: Trend.Flat });
  });

  it('is flat and has no percent without prior data', () => {
    expect(deltaOf(40, 0)).toEqual({ percent: null, trend: Trend.Flat });
    expect(deltaOf(0, 0)).toEqual({ percent: null, trend: Trend.Flat });
  });

  it('is flat when the change rounds to zero', () => {
    expect(deltaOf(1001, 1000)).toEqual({ percent: 0, trend: Trend.Flat });
  });
});

describe('dailyPoints', () => {
  const window = { from: '2026-12-09', to: FRIDAY };
  const rows = [
    [{ key: '2026-12-09T00:00:00.000Z', visitors: 10, pageviews: 20 }, { key: '2026-12-11T00:00:00.000Z', visitors: 4, pageviews: 6 }],
    [{ key: '2026-12-09T00:00:00.000Z', visitors: 5, pageviews: 7 }]
  ];

  it('has one point per day, summed over sites, zero where nothing was read', () => {
    expect(dailyPoints(rows, window, FRIDAY, 'visitors').map((point) => [point.day, point.value])).toEqual([
      ['2026-12-09', 15],
      ['2026-12-10', 0],
      ['2026-12-11', 4]
    ]);
  });

  it('follows the metric', () => {
    expect(dailyPoints(rows, window, FRIDAY, 'pageviews')[0].value).toBe(27);
  });

  it('marks only today as partial', () => {
    expect(dailyPoints(rows, window, FRIDAY, 'visitors').map((point) => point.partial)).toEqual([false, false, true]);
    expect(dailyPoints(rows, window, '2026-12-12', 'visitors').some((point) => point.partial)).toBe(false);
  });
});
