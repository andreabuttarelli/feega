export type RangePreset = '7d' | '30d' | '90d' | 'custom';

export type StatsRange = { preset: RangePreset; from: string; to: string };

const PRESET_DAYS = { '7d': 7, '30d': 30, '90d': 90 } as const;
const DEFAULT_PRESET = '30d';
const MAX_CUSTOM_DAYS = 365;
const MS_PER_DAY = 86_400_000;
const DAY_LENGTH = 10;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const isoDay = (date: Date) => date.toISOString().slice(0, DAY_LENGTH);

export function shiftDay(day: string, days: number) {
  return isoDay(new Date(Date.parse(day) + days * MS_PER_DAY));
}

export function eachDay(from: string, to: string) {
  const days: string[] = [];

  for (let day = from; day <= to; day = shiftDay(day, 1)) {
    days.push(day);
  }

  return days;
}

function validDay(value: string | null): value is string {
  return value !== null && ISO_DAY.test(value) && isoDay(new Date(value)) === value;
}

function lastDays(days: number, preset: RangePreset, today: string): StatsRange {
  return { preset, from: shiftDay(today, 1 - days), to: today };
}

function custom(params: URLSearchParams, today: string): StatsRange | null {
  const a = params.get('from');
  const b = params.get('to');
  if (!validDay(a) || !validDay(b)) {
    return null;
  }

  const [from, to] = a <= b ? [a, b] : [b, a];
  const end = to > today ? today : to;
  const floor = shiftDay(end, 1 - MAX_CUSTOM_DAYS);

  return { preset: 'custom', from: from < floor ? floor : from, to: end };
}

export function parseRange(params: URLSearchParams, now: Date): StatsRange {
  const today = isoDay(now);
  const preset = params.get('range');

  if (preset === '7d' || preset === '30d' || preset === '90d') {
    return lastDays(PRESET_DAYS[preset], preset, today);
  }

  const own = preset === 'custom' ? custom(params, today) : null;

  return own ?? lastDays(PRESET_DAYS[DEFAULT_PRESET], DEFAULT_PRESET, today);
}
