import { InternalScope } from '$lib/admin/internal-scope';
import { Granularity, weeksFor } from '$lib/admin/retention-activated';
import { DEFAULT_FILTERS, type RetentionFilters } from '$lib/admin/retention-filters';
import { shiftDay, type StatsRange } from './stats-range';
import { stickinessRows, type StickinessRaw } from '$lib/admin/stickiness';

export type ActivityRow = { install_id: string; created_at: string; country: string | null };

export type ActiveNowRaw = { count: number; minutes: { ago: number; installs: number }[] };
export type CountryRaw = { country: string | null; installs: number };
export type CohortRaw = {
  firsts: { day: string; installs: number }[];
  retained: { offset: number; installs: number }[];
  weekActive: { week: string; offset: number; installs: number }[];
};

export type CohortResult = { raw: CohortRaw; filters: RetentionFilters; extended: boolean; internal: boolean };
export type ActivatedResult = { raw: CohortRaw; internal: boolean };

export type InsightsSource = {
  activeNow: (now: Date) => Promise<ActiveNowRaw>;
  countries: (range: StatsRange, scope: InternalScope) => Promise<CountryRaw[]>;
  cohorts: (range: StatsRange, today: string, filters: RetentionFilters, scope: InternalScope) => Promise<CohortResult>;
  activated: (range: StatsRange, today: string, scope: InternalScope) => Promise<ActivatedResult | null>;
  internalReady: () => Promise<boolean>;
  stickiness?: (now: Date, scope: InternalScope) => Promise<StickinessRaw[] | null>;
};

export enum InsightPart {
  ActiveNow = 'activeNow',
  Countries = 'countries',
  Retention = 'retention'
}

export const ALL_PARTS = [InsightPart.ActiveNow, InsightPart.Countries, InsightPart.Retention];

export const PERCENT = 100;
export const LOOKBACK_DAYS = 30;
export const RETENTION_DAYS = 30;
export const COHORT_WEEKS = 4;
const DEFAULT_WEEKS = Array.from({ length: COHORT_WEEKS }, (_, index) => index + 1);
export const DAYS_PER_WEEK = 7;
export const ACTIVE_NOW_MINUTES = 5;
export const SERIES_MINUTES = 30;
const TOP_COUNTRIES = 15;
const MS_PER_DAY = 86_400_000;
const UNKNOWN = 'Unknown';

export const percent = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * PERCENT));

export const weekStart = (value: string) => {
  const weekday = (new Date(value).getUTCDay() + 6) % DAYS_PER_WEEK;
  return shiftDay(value, -weekday);
};

const EMPTY_ACTIVE_NOW = { count: 0, series: Array.from({ length: SERIES_MINUTES }, () => 0) };

function activeNow(raw: ActiveNowRaw) {
  const series = Array.from({ length: SERIES_MINUTES }, () => 0);

  for (const { ago, installs } of raw.minutes) {
    if (ago >= 0 && ago < SERIES_MINUTES) {
      series[SERIES_MINUTES - 1 - ago] = installs;
    }
  }

  return { count: raw.count, series };
}

function countries(raw: CountryRaw[]) {
  const byCountry = new Map<string, number>();

  for (const { country, installs } of raw) {
    const name = country ?? UNKNOWN;
    byCountry.set(name, (byCountry.get(name) ?? 0) + installs);
  }

  const total = [...byCountry.values()].reduce((sum, count) => sum + count, 0);

  return [...byCountry]
    .map(([country, count]) => ({ country, installs: count, share: percent(count, total) }))
    .sort((a, b) => b.installs - a.installs || a.country.localeCompare(b.country))
    .slice(0, TOP_COUNTRIES);
}

function dailyRetention(raw: CohortRaw, today: string) {
  const retained = new Map(raw.retained.map((row) => [row.offset, row.installs]));

  return Array.from({ length: RETENTION_DAYS }, (_, index) => {
    const offset = index + 1;
    const eligible = raw.firsts.filter((first) => shiftDay(first.day, offset) <= today).reduce((sum, first) => sum + first.installs, 0);
    const kept = retained.get(offset) ?? 0;

    return { day: offset, eligible, retained: kept, rate: percent(kept, eligible) };
  });
}

function weeklyCohorts(raw: CohortRaw, range: StatsRange, today: string, weeks_: readonly number[] = DEFAULT_WEEKS) {
  const active = new Map(raw.weekActive.map((row) => [`${row.week}:${row.offset}`, row.installs]));
  const weeks: string[] = [];

  for (let week = weekStart(range.from); week <= range.to; week = shiftDay(week, DAYS_PER_WEEK)) {
    weeks.push(week);
  }

  return weeks.map((week) => {
    const installs = raw.firsts.filter((first) => weekStart(first.day) === week).reduce((sum, first) => sum + first.installs, 0);
    const cells = weeks_.map((offset) => {
      const start = shiftDay(week, offset * DAYS_PER_WEEK);
      const end = shiftDay(start, DAYS_PER_WEEK - 1);
      if (end > today || installs === 0) {
        return { week: offset, rate: null };
      }

      return { week: offset, rate: percent(active.get(`${week}:${offset}`) ?? 0, installs) };
    });

    return { week, installs, cells };
  });
}

const daysBetween = (from: string, to: string) => Math.floor((Date.parse(to) - Date.parse(from)) / MS_PER_DAY);

function activatedView(result: ActivatedResult | null, range: StatsRange, today: string) {
  if (!result) {
    return null;
  }

  const weeks = weeksFor(Granularity.Week, daysBetween(range.from, today));

  return { weeks, cohorts: weeklyCohorts(result.raw, range, today, weeks), internal: result.internal };
}

export async function loadInsights(source: InsightsSource, range: StatsRange, now: Date, parts: readonly InsightPart[], filters: RetentionFilters = DEFAULT_FILTERS, scope: InternalScope = InternalScope.Exclude) {
  try {
    const today = now.toISOString().slice(0, 10);
    const wants = (part: InsightPart) => parts.includes(part);
    const [active, own, cohort, activated, sticky] = await Promise.all([
      wants(InsightPart.ActiveNow) ? source.activeNow(now) : null,
      wants(InsightPart.Countries) ? source.countries(range, scope) : null,
      wants(InsightPart.Retention) ? source.cohorts(range, today, filters, scope) : null,
      wants(InsightPart.Retention) ? source.activated(range, today, scope) : null,
      wants(InsightPart.Retention) && source.stickiness ? source.stickiness(now, scope) : null
    ]);
    const none: CohortRaw = { firsts: [], retained: [], weekActive: [] };

    return {
      range,
      countries: own ? countries(own) : [],
      activeNow: active ? activeNow(active) : EMPTY_ACTIVE_NOW,
      dailyRetention: cohort ? dailyRetention(cohort.raw, today) : dailyRetention(none, today),
      weeklyCohorts: cohort ? weeklyCohorts(cohort.raw, range, today) : [],
      retention: cohort ? { requested: filters, applied: cohort.filters, extended: cohort.extended, internal: cohort.internal } : null,
      activated: activatedView(activated, range, today),
      stickiness: sticky ? stickinessRows(sticky) : null
    };
  } catch (error) {
    console.error('admin stats: insights failed', error);
    return null;
  }
}
