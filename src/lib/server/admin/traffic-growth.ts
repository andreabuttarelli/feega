import { shiftDay } from './stats-range';

export type Metric = 'visitors' | 'pageviews';

export type Weekly = { day: string; visitors: number; pageviews: number }[];

export type SeriesPoint = { day: string; value: number; total: number; growth: number | null; partial: boolean };

export type Series = { points: SeriesPoint[]; last: number; change: number | null; average: number; avgGrowth: number | null };

const LAST_DAY_OF_WEEK = 6;
const PERCENT = 100;
const TENTH = 10;

export const growthPercent = (now: number, before: number) => (before === 0 ? null : Math.round(((now - before) / before) * PERCENT));

function compounded(first: number, last: number, periods: number) {
  if (periods < 1 || first <= 0 || last <= 0) {
    return null;
  }

  return Math.round((Math.pow(last / first, 1 / periods) - 1) * PERCENT * TENTH) / TENTH;
}

export function weeklySeries(weeks: Weekly, metric: Metric, rangeEnd: string): Series {
  const isFull = (day: string) => shiftDay(day, LAST_DAY_OF_WEEK) <= rangeEnd;
  let running = 0;

  const points = weeks.map((week, index) => {
    const value = week[metric];
    const before = weeks[index - 1];
    const partial = !isFull(week.day);
    running += value;

    return { day: week.day, value, total: running, partial, growth: partial || !before ? null : growthPercent(value, before[metric]) };
  });

  const full = points.filter((point) => !point.partial);
  const traffic = full.slice(Math.max(0, full.findIndex((point) => point.value > 0)));
  const span = full.some((point) => point.value > 0) ? traffic : [];
  const last = full.at(-1)?.value ?? 0;
  const before = full.at(-2);

  return {
    points,
    last,
    change: before ? growthPercent(last, before.value) : null,
    average: span.length ? Math.round(span.reduce((sum, point) => sum + point.value, 0) / span.length) : 0,
    avgGrowth: span.length > 1 ? compounded(span[0].value, span[span.length - 1].value, span.length - 1) : null
  };
}
