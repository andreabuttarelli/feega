import { DEFAULT_FILTERS } from '$lib/admin/retention-filters';
import { ACTIVE_NOW_MINUTES, COHORT_WEEKS, DAYS_PER_WEEK, LOOKBACK_DAYS, RETENTION_DAYS, SERIES_MINUTES, weekStart, type ActivityRow, type CohortRaw, type InsightsSource } from './stats-insights';
import { shiftDay, type StatsRange } from './stats-range';

type Install = { first: string; days: Set<string>; country: string | null; lastSeen: string };

const MS_PER_MINUTE = 60_000;

const day = (iso: string) => iso.slice(0, 10);

function installsOf(rows: ActivityRow[]) {
  const installs = new Map<string, Install>();

  for (const { install_id, created_at, country } of rows) {
    const date = day(created_at);
    const own = installs.get(install_id) ?? { first: date, days: new Set<string>(), country, lastSeen: created_at };
    own.days.add(date);
    own.first = date < own.first ? date : own.first;
    if (created_at >= own.lastSeen) {
      own.lastSeen = created_at;
      own.country = country;
    }
    installs.set(install_id, own);
  }

  return installs;
}

const inRange = (date: string, range: StatsRange) => date >= range.from && date <= range.to;

function countsOf<K>(keys: K[]) {
  const counts = new Map<K, number>();

  for (const key of keys) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return counts;
}

function cohortOf(rows: ActivityRow[], range: StatsRange): CohortRaw {
  const cohort = [...installsOf(rows).values()].filter((install) => inRange(install.first, range));
  const retainedOffsets = cohort.flatMap((install) => Array.from({ length: RETENTION_DAYS }, (_, index) => index + 1).filter((offset) => install.days.has(shiftDay(install.first, offset))));
  const activeCells = cohort.flatMap((install) => {
    const week = weekStart(install.first);
    return Array.from({ length: COHORT_WEEKS }, (_, index) => index + 1)
      .filter((offset) => [...install.days].some((date) => date >= shiftDay(week, offset * DAYS_PER_WEEK) && date <= shiftDay(week, offset * DAYS_PER_WEEK + DAYS_PER_WEEK - 1)))
      .map((offset) => `${week}:${offset}`);
  });

  return {
    firsts: [...countsOf(cohort.map((install) => install.first))].map(([first, installs]) => ({ day: first, installs })),
    retained: [...countsOf(retainedOffsets)].map(([offset, installs]) => ({ offset, installs })),
    weekActive: [...countsOf(activeCells)].map(([cell, installs]) => {
      const [week, offset] = cell.split(':');
      return { week, offset: Number(offset), installs };
    })
  };
}

export const pagedInsights = (activity: (since: string) => Promise<ActivityRow[]>): InsightsSource => ({
  activeNow: async (now) => {
    const rows = await activity(new Date(now.getTime() - SERIES_MINUTES * MS_PER_MINUTE).toISOString());
    const ago = (row: ActivityRow) => Math.floor((now.getTime() - Date.parse(row.created_at)) / MS_PER_MINUTE);
    const live = rows.filter((row) => ago(row) >= 0 && ago(row) < SERIES_MINUTES);
    const perMinute = new Map<number, Set<string>>();

    for (const row of live) {
      perMinute.set(ago(row), (perMinute.get(ago(row)) ?? new Set<string>()).add(row.install_id));
    }

    const recent = live.filter((row) => ago(row) < ACTIVE_NOW_MINUTES).map((row) => row.install_id);

    return { count: new Set(recent).size, minutes: [...perMinute].map(([minute, ids]) => ({ ago: minute, installs: ids.size })) };
  },

  countries: async (range) => {
    const rows = await activity(range.from);
    const installs = [...installsOf(rows).values()].filter((install) => [...install.days].some((date) => inRange(date, range)));

    return [...countsOf(installs.map((install) => install.country))].map(([country, count]) => ({ country, installs: count }));
  },

  cohorts: async (range) => ({ raw: cohortOf(await activity(shiftDay(range.from, -LOOKBACK_DAYS)), range), filters: DEFAULT_FILTERS, extended: false, internal: false }),

  activated: async () => null,

  internalReady: async () => false
});
