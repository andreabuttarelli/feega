import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTROLS, Interval, Range } from './dashboard-controls';
import { bucketsOf, groupedValues, keyOf, rowsIn, spansOf, timeSeries, valueOf, withFilters } from './dashboard-query';
import { Agg } from './dashboard-spec';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-20T12:00:00Z');
const day = (n: number) => new Date(NOW - n * DAY).toISOString().slice(0, 10);

describe('spansOf', () => {
  it('turns a preset into the last N days and the N days before', () => {
    const { current, previous } = spansOf({ ...DEFAULT_CONTROLS, range: Range.Week }, NOW);

    expect(current.to - current.from).toBe(7 * DAY);
    expect(previous.to).toBe(current.from);
    expect(previous.to - previous.from).toBe(7 * DAY);
  });

  it('reads a custom range as whole days, end included', () => {
    const { current, previous } = spansOf({ ...DEFAULT_CONTROLS, range: Range.Custom, from: '2026-12-01', to: '2026-12-10' }, NOW);

    expect(current).toEqual({ from: Date.parse('2026-12-01'), to: Date.parse('2026-12-11') });
    expect(previous.to).toBe(current.from);
    expect(previous.to - previous.from).toBe(10 * DAY);
  });

  it('falls back to the default range when a custom one is incomplete', () => {
    const { current } = spansOf({ ...DEFAULT_CONTROLS, range: Range.Custom }, NOW);

    expect(current.to - current.from).toBe(30 * DAY);
  });
});

describe('rows', () => {
  const rows = [{ d: day(1), n: 1, channel: 'ads' }, { d: day(10), n: 2, channel: 'seo' }, { d: day(40), n: 4, channel: 'ads' }];

  it('keeps the rows dated inside the span', () => {
    expect(rowsIn(rows, 'd', spansOf(DEFAULT_CONTROLS, NOW).current).map((r) => r.n)).toEqual([1, 2]);
  });

  it('filters on the chosen values and leaves rows alone when the column is not there', () => {
    expect(withFilters(rows, { channel: 'ads' }).map((r) => r.n)).toEqual([1, 4]);
    expect(withFilters(rows, { nothing: 'x' })).toEqual(rows);
    expect(withFilters(rows, { channel: '' })).toEqual(rows);
  });
});

describe('aggregation', () => {
  const rows = [{ g: 'a', n: 1 }, { g: 'b', n: 5 }, { g: 'a', n: 3 }, { g: 'c', n: null }];

  it('aggregates a column and says null when there is nothing to aggregate', () => {
    expect(valueOf(rows, Agg.Sum, 'n')).toBe(9);
    expect(valueOf(rows, Agg.Count)).toBe(4);
    expect(valueOf([], Agg.Avg, 'n')).toBeNull();
  });

  it('groups, orders by value and cuts to a limit', () => {
    expect(groupedValues(rows, 'g', Agg.Sum, 'n', 2)).toEqual([{ label: 'b', value: 5 }, { label: 'a', value: 4 }]);
  });
});

describe('time series', () => {
  const span = spansOf({ ...DEFAULT_CONTROLS, range: Range.Week }, NOW).current;
  const rows = [{ d: day(1), v: 2, ch: 'ads' }, { d: day(1), v: 3, ch: 'seo' }, { d: day(3), v: 4, ch: 'ads' }];

  it('fills every day of the span with zero where nothing happened', () => {
    const { labels, series } = timeSeries(rows, { by: 'd', interval: Interval.Day, agg: Agg.Sum, field: 'v' }, span);

    expect(labels).toHaveLength(7);
    expect(series).toEqual([{ name: 'v', values: [0, 0, 0, 4, 0, 5, 0] }]);
  });

  it('makes one series per group value', () => {
    const { series } = timeSeries(rows, { by: 'd', interval: Interval.Day, agg: Agg.Sum, field: 'v', group: 'ch' }, span);

    expect(series.map((s) => s.name)).toEqual(['ads', 'seo']);
    expect(series[1].values.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('buckets by week starting on Monday and by month', () => {
    expect(keyOf(Date.parse('2026-12-20'), Interval.Week)).toBe('2026-12-14');
    expect(keyOf(Date.parse('2026-12-20'), Interval.Month)).toBe('2026-12-01');
    expect(bucketsOf({ from: Date.parse('2026-11-15'), to: Date.parse('2026-12-20') }, Interval.Month)).toEqual(['2026-11-01', '2026-12-01']);
  });

  it('without a span uses the buckets that exist', () => {
    expect(timeSeries(rows, { by: 'd', interval: Interval.Day, agg: Agg.Count }, null).labels).toHaveLength(2);
  });
});
