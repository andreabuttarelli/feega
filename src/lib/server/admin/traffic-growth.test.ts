import { describe, expect, it } from 'vitest';
import { growthPercent, weeklySeries } from './traffic-growth';

const week = (day: string, value: number) => ({ day, visitors: value, pageviews: value * 2 });

const WEEKS = [week('2026-10-26', 0), week('2026-11-02', 100), week('2026-11-09', 200), week('2026-11-16', 400), week('2026-11-23', 500)];
const SATURDAY = '2026-11-28';
const SUNDAY = '2026-11-29';

describe('growth percent', () => {
  it('is the change against the week before, rounded', () => {
    expect(growthPercent(200, 100)).toBe(100);
    expect(growthPercent(50, 100)).toBe(-50);
    expect(growthPercent(110, 300)).toBe(-63);
  });

  it('has none when the week before had no traffic', () => {
    expect(growthPercent(5, 0)).toBeNull();
  });
});

describe('weekly series', () => {
  it('gives each full week its growth against the week before, and none to the first week with traffic', () => {
    const { points } = weeklySeries(WEEKS, 'visitors', SATURDAY);

    expect(points.map((point) => point.growth)).toEqual([null, null, 100, 100, null]);
  });

  it('marks the week in progress as partial and leaves it out of growth', () => {
    const { points } = weeklySeries(WEEKS, 'visitors', SATURDAY);

    expect(points.map((point) => point.partial)).toEqual([false, false, false, false, true]);
  });

  it('counts a week as full once the range ends on its Sunday', () => {
    const { points, last } = weeklySeries(WEEKS, 'visitors', SUNDAY);

    expect(points[4]).toMatchObject({ partial: false, growth: 25 });
    expect(last).toBe(500);
  });

  it('adds up the metric as a cumulative total, partial week included', () => {
    const { points } = weeklySeries(WEEKS, 'visitors', SATURDAY);

    expect(points.map((point) => point.total)).toEqual([0, 100, 300, 700, 1200]);
  });

  it('follows the metric asked for', () => {
    const { points, last } = weeklySeries(WEEKS, 'pageviews', SATURDAY);

    expect(points[3].value).toBe(800);
    expect(last).toBe(800);
  });

  it('reports the last full week against the one before', () => {
    expect(weeklySeries(WEEKS, 'visitors', SATURDAY)).toMatchObject({ last: 400, change: 100 });
  });

  it('averages the visits per full week from the first week with traffic', () => {
    expect(weeklySeries(WEEKS, 'visitors', SATURDAY).average).toBe(233);
  });

  it('compounds the weekly rate from the first week with traffic to the last full week', () => {
    expect(weeklySeries(WEEKS, 'visitors', SATURDAY).avgGrowth).toBe(100);
    expect(weeklySeries([week('2026-11-09', 100), week('2026-11-16', 110), week('2026-11-23', 121)], 'visitors', SUNDAY).avgGrowth).toBe(10);
  });

  it('is not the mean of the weekly percentages', () => {
    const uneven = [week('2026-11-09', 100), week('2026-11-16', 200), week('2026-11-23', 200)];

    expect(weeklySeries(uneven, 'visitors', SUNDAY).avgGrowth).toBe(41.4);
  });

  it('has no average growth with fewer than two full weeks with traffic', () => {
    expect(weeklySeries([week('2026-11-16', 0), week('2026-11-23', 50)], 'visitors', SUNDAY).avgGrowth).toBeNull();
    expect(weeklySeries([], 'visitors', SUNDAY)).toMatchObject({ points: [], last: 0, change: null, average: 0, avgGrowth: null });
  });
});
