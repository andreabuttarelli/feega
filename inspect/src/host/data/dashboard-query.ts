import { Interval, RANGE_DAYS, Range, type ControlState } from './dashboard-controls';
import { Agg } from './dashboard-spec';
import type { Cell, Row } from './data-model';

export type Span = { from: number; to: number };
export type Spans = { current: Span; previous: Span };
export type SeriesQuery = { by: string; interval: Interval; agg: Agg; field?: string; group?: string };
export type Series = { name: string; values: number[] };
export type Grouped = { label: string; value: number };

const DAY_MS = 86_400_000;
const DAYS_PER_WEEK = 7;
const SUNDAY_TO_MONDAY = 6;
const MAX_SERIES = 6;
const DATE_LENGTH = 10;

const num = (cell: Cell | undefined): number | null => (typeof cell === 'number' && Number.isFinite(cell) ? cell : null);
const show = (cell: Cell | undefined): string => (cell === null || cell === undefined ? '' : String(cell));
const dateOf = (time: number) => new Date(time).toISOString().slice(0, DATE_LENGTH);

const AGGREGATE: Record<Agg, (values: number[]) => number> = {
  [Agg.Count]: (values) => values.length,
  [Agg.Sum]: (values) => values.reduce((total, v) => total + v, 0),
  [Agg.Avg]: (values) => (values.length ? AGGREGATE[Agg.Sum](values) / values.length : 0),
  [Agg.Min]: (values) => Math.min(...values),
  [Agg.Max]: (values) => Math.max(...values)
};

export function valueOf(rows: Row[], agg: Agg, field?: string): number | null {
  if (agg === Agg.Count) {
    return rows.length;
  }
  const values = rows.flatMap((row) => num(row[field ?? '']) ?? []);

  return values.length ? AGGREGATE[agg](values) : null;
}

export function spansOf(state: ControlState, now: number): Spans {
  const custom = state.range === Range.Custom && state.from && state.to && Date.parse(state.from) <= Date.parse(state.to);
  const to = custom ? Date.parse(state.to!) + DAY_MS : Math.floor(now / DAY_MS) * DAY_MS + DAY_MS;
  const length = custom ? to - Date.parse(state.from!) : RANGE_DAYS[state.range === Range.Custom ? Range.Month : state.range] * DAY_MS;

  return { current: { from: to - length, to }, previous: { from: to - 2 * length, to: to - length } };
}

export const rowsIn = (rows: Row[], by: string, span: Span): Row[] =>
  rows.filter((row) => {
    const time = Date.parse(show(row[by]));

    return time >= span.from && time < span.to;
  });

export function withFilters(rows: Row[], filters: Record<string, string>): Row[] {
  const active = Object.entries(filters).filter(([, value]) => value !== '');

  return rows.filter((row) => active.every(([field, value]) => !(field in row) || show(row[field]) === value));
}

export function keyOf(time: number, interval: Interval): string {
  const date = new Date(time);
  if (interval === Interval.Month) {
    return dateOf(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  }
  const midnight = Math.floor(time / DAY_MS) * DAY_MS;
  if (interval === Interval.Day) {
    return dateOf(midnight);
  }
  const sinceMonday = (new Date(midnight).getUTCDay() + SUNDAY_TO_MONDAY) % DAYS_PER_WEEK;

  return dateOf(midnight - sinceMonday * DAY_MS);
}

const NEXT: Record<Interval, (time: number) => number> = {
  [Interval.Day]: (time) => time + DAY_MS,
  [Interval.Week]: (time) => time + DAYS_PER_WEEK * DAY_MS,
  [Interval.Month]: (time) => {
    const date = new Date(time);

    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  }
};

export function bucketsOf(span: Span, interval: Interval): string[] {
  const keys: string[] = [];
  for (let time = Date.parse(keyOf(span.from, interval)); time < span.to; time = NEXT[interval](time)) {
    keys.push(dateOf(time));
  }

  return keys;
}

export function groupedValues(rows: Row[], group: string, agg: Agg, field: string | undefined, limit?: number): Grouped[] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = show(row[group]);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const values = [...groups].flatMap(([label, inside]) => {
    const value = valueOf(inside, agg, field);

    return value === null ? [] : [{ label, value }];
  });

  return values.sort((a, b) => b.value - a.value).slice(0, limit);
}

export function timeSeries(rows: Row[], query: SeriesQuery, span: Span | null): { labels: string[]; series: Series[] } {
  const keyed = rows.flatMap((row) => {
    const time = Date.parse(show(row[query.by]));

    return Number.isNaN(time) ? [] : [{ row, key: keyOf(time, query.interval) }];
  });
  const labels = span ? bucketsOf(span, query.interval) : [...new Set(keyed.map((k) => k.key))].sort();
  const names = query.group ? groupedValues(rows, query.group, query.agg, query.field, MAX_SERIES).map((g) => g.label) : [query.field ?? query.agg];
  const series = names.map((name) => ({
    name,
    values: labels.map((label) => valueOf(keyed.filter((k) => k.key === label && (!query.group || show(k.row[query.group]) === name)).map((k) => k.row), query.agg, query.field) ?? 0)
  }));

  return { labels, series };
}
