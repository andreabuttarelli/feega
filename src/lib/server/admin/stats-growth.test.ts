import { describe, expect, it, vi } from 'vitest';
import { ADOPTION_METRICS, GROWTH_METRICS, GrowthMetric, NOT_TRACKED, firstDayCounts, loadGrowth, type GrowthSource } from './stats-growth';

const RANGE = { preset: '7d', from: '2026-12-01', to: '2026-12-05' } as const;

const at = (day: string) => `${day}T12:00:00+00:00`;

const source = (rows: Partial<Record<GrowthMetric, { key: string; at: string }[]>>): GrowthSource => ({ firstDays: async (metric) => firstDayCounts(rows[metric] ?? []) });

describe('growth series', () => {
  it('counts each entity once, on the day it first appears', async () => {
    const growth = await loadGrowth(
      source({
        [GrowthMetric.Installs]: [
          { key: 'a', at: at('2026-12-02') },
          { key: 'a', at: at('2026-12-04') },
          { key: 'b', at: at('2026-12-02') }
        ]
      }),
      [GrowthMetric.Installs],
      RANGE
    );
    const installs = growth[0];

    expect(installs.series?.find((point) => point.day === '2026-12-02')?.count).toBe(2);
    expect(installs.series?.find((point) => point.day === '2026-12-04')?.count).toBe(0);
  });

  it('starts the cumulative line from everything that came before the range', async () => {
    const growth = await loadGrowth(
      source({
        [GrowthMetric.Users]: [
          { key: 'old1', at: at('2026-10-01') },
          { key: 'old2', at: at('2026-11-15') },
          { key: 'new', at: at('2026-12-03') }
        ]
      }),
      [GrowthMetric.Users],
      RANGE
    );
    const [first, , third] = growth[0].series ?? [];

    expect(first).toEqual({ day: '2026-12-01', count: 0, total: 2 });
    expect(third).toEqual({ day: '2026-12-03', count: 1, total: 3 });
  });

  it('gives one point per day of the range and the ever total', async () => {
    const growth = await loadGrowth(source({ [GrowthMetric.Teams]: [{ key: 'o', at: at('2026-12-05') }, { key: 'p', at: at('2026-09-05') }] }), [GrowthMetric.Teams], RANGE);

    expect(growth[0].series).toHaveLength(5);
    expect(growth[0].ever).toBe(2);
    expect(growth[0].inRange).toBe(1);
  });

  it('marks one failing metric empty and keeps the others', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const growth = await loadGrowth(
      { firstDays: async (metric) => (metric === GrowthMetric.Users ? Promise.reject(new Error('down')) : [{ day: '2026-12-02', count: 1 }]) },
      [GrowthMetric.Users, GrowthMetric.Teams],
      RANGE
    );

    expect(growth[0].series).toBeNull();
    expect(growth[1].series).not.toBeNull();
    error.mockRestore();
  });
});

describe('what is tracked', () => {
  it('shows installs, devices, users and teams as growth', () => {
    expect(GROWTH_METRICS).toEqual([GrowthMetric.Installs, GrowthMetric.Devices, GrowthMetric.Users, GrowthMetric.Teams]);
  });

  it('shows relay shares, collaboration, Cloud projects, first edits, sign-ins and GitHub as adoption', () => {
    expect(ADOPTION_METRICS).toEqual([
      GrowthMetric.RelayShares,
      GrowthMetric.Collaborations,
      GrowthMetric.CloudProjects,
      GrowthMetric.FirstEdits,
      GrowthMetric.SignIns,
      GrowthMetric.GithubConnections
    ]);
  });

  it('lists what has no data yet with the smallest event to add', () => {
    expect(NOT_TRACKED.map((item) => item.label)).toContain('Pull requests or commits made from Feega');
    expect(NOT_TRACKED.every((item) => item.event.length > 0)).toBe(true);
  });
});

describe('first day counts', () => {
  it('turns timestamps into one count per first day', () => {
    const counts = firstDayCounts([
      { key: 'a', at: at('2026-12-02') },
      { key: 'a', at: at('2026-12-04') },
      { key: 'b', at: at('2026-12-02') },
      { key: 'c', at: at('2026-12-03') }
    ]);

    expect(counts.toSorted((x, y) => x.day.localeCompare(y.day))).toEqual([
      { day: '2026-12-02', count: 2 },
      { day: '2026-12-03', count: 1 }
    ]);
  });

  it('feeds a sql style source into the same series', async () => {
    const growth = await loadGrowth(
      {
        firstDays: async () => [
          { day: '2026-10-01', count: 5 },
          { day: '2026-12-03', count: 2 }
        ]
      },
      [GrowthMetric.Users],
      RANGE
    );

    expect(growth[0].ever).toBe(7);
    expect(growth[0].series?.[0].total).toBe(5);
    expect(growth[0].series?.at(-1)?.total).toBe(7);
  });
});
