import { eachDay, shiftDay } from './stats-range';
import type { Metric } from './traffic-growth';
import type { TrafficRow } from './traffic-vercel';

export enum Period {
  Last7 = '7d',
  ThisWeek = 'week',
  Last30 = '30d'
}

export enum Trend {
  Up = 'up',
  Down = 'down',
  Flat = 'flat'
}

export type DayWindow = { from: string; to: string };

export type Delta = { percent: number | null; trend: Trend };

export type DayPoint = { day: string; value: number; partial: boolean };

export const DEFAULT_PERIOD = Period.Last7;

export const PERIOD_PARAM = 'period';
const DAYS_PER_WEEK = 7;
const MONDAY_OFFSET = 6;
const PERCENT = 100;
const DAY_LENGTH = 10;
const PERIODS = Object.values(Period);
const FIXED_DAYS = { [Period.Last7]: 7, [Period.Last30]: 30 } as const;

export function periodOf(params: URLSearchParams) {
  return PERIODS.find((period) => period === params.get(PERIOD_PARAM)) ?? DEFAULT_PERIOD;
}

const daysSinceMonday = (day: string) => (new Date(day).getUTCDay() + MONDAY_OFFSET) % DAYS_PER_WEEK;

function lengthOf(period: Period, today: string) {
  if (period === Period.ThisWeek) {
    return daysSinceMonday(today) + 1;
  }

  return FIXED_DAYS[period];
}

export function periodWindows(period: Period, today: string) {
  const length = lengthOf(period, today);
  const shift = period === Period.ThisWeek ? DAYS_PER_WEEK : length;
  const current = { from: shiftDay(today, 1 - length), to: today };

  return { current, previous: { from: shiftDay(current.from, -shift), to: shiftDay(today, -shift) } };
}

export function deltaOf(now: number, before: number): Delta {
  if (before === 0) {
    return { percent: null, trend: Trend.Flat };
  }

  const percent = Math.round(((now - before) / before) * PERCENT);

  if (percent === 0) {
    return { percent, trend: Trend.Flat };
  }

  return { percent, trend: percent > 0 ? Trend.Up : Trend.Down };
}

export function dailyPoints(sites: TrafficRow[][], window: DayWindow, today: string, metric: Metric): DayPoint[] {
  const totals = new Map<string, number>();

  for (const row of sites.flat()) {
    const day = row.key.slice(0, DAY_LENGTH);
    totals.set(day, (totals.get(day) ?? 0) + row[metric]);
  }

  return eachDay(window.from, window.to).map((day) => ({ day, value: totals.get(day) ?? 0, partial: day === today }));
}
