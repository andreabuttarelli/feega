import { describe, expect, it, vi } from 'vitest';
import { InternalScope } from '$lib/admin/internal-scope';
import { DEFAULT_FILTERS } from '$lib/admin/retention-filters';
import { ALL_PARTS, InsightPart, loadInsights, type ActivityRow, type InsightsSource } from './stats-insights';
import { pagedInsights } from './stats-insights-paged';

const NOW = new Date('2026-12-05T10:00:00Z');
const RANGE = { preset: '30d', from: '2026-11-06', to: '2026-12-05' } as const;

const row = (install_id: string, day: string, country: string | null = 'IT', time = '12:00:00'): ActivityRow => ({
  install_id,
  created_at: `${day}T${time}+00:00`,
  country
});

const notAsked = async () => Promise.reject(new Error('not asked'));

const source = (over: Partial<InsightsSource>): InsightsSource => ({ activeNow: notAsked, countries: notAsked, cohorts: notAsked, activated: async () => null, internalReady: async () => true, ...over });

const load = (rows: ActivityRow[], range = RANGE) => loadInsights(pagedInsights(async () => rows), range, NOW, ALL_PARTS);

describe('countries', () => {
  it('counts distinct installs per country in range, biggest first', async () => {
    const insights = await load([
      row('a', '2026-11-20', 'IT'),
      row('a', '2026-11-21', 'IT'),
      row('b', '2026-11-20', 'IT'),
      row('c', '2026-11-22', 'US'),
      row('d', '2026-10-01', 'US')
    ]);

    expect(insights?.countries).toEqual([
      { country: 'IT', installs: 2, share: 67 },
      { country: 'US', installs: 1, share: 33 }
    ]);
  });

  it('files installs without a country under Unknown', async () => {
    const insights = await load([row('a', '2026-11-20', null)]);

    expect(insights?.countries).toEqual([{ country: 'Unknown', installs: 1, share: 100 }]);
  });

  it('uses the latest country of an install that moved', async () => {
    const insights = await load([row('a', '2026-11-20', 'IT'), row('a', '2026-11-25', 'DE')]);

    expect(insights?.countries).toEqual([{ country: 'DE', installs: 1, share: 100 }]);
  });
});

describe('active now', () => {
  it('counts installs seen in the last 5 minutes', async () => {
    const insights = await load([
      row('a', '2026-12-05', 'IT', '09:57:00'),
      row('a', '2026-12-05', 'IT', '09:59:30'),
      row('b', '2026-12-05', 'IT', '09:55:30'),
      row('c', '2026-12-05', 'IT', '09:54:00')
    ]);

    expect(insights?.activeNow.count).toBe(2);
  });

  it('gives one value per minute over the last 30 minutes', async () => {
    const insights = await load([row('a', '2026-12-05', 'IT', '09:59:30'), row('b', '2026-12-05', 'IT', '09:59:10'), row('c', '2026-12-05', 'IT', '09:30:10')]);
    const series = insights?.activeNow.series ?? [];

    expect(series).toHaveLength(30);
    expect(series.at(-1)).toBe(2);
    expect(series[0]).toBe(1);
  });
});

describe('daily retention', () => {
  it('shares the installs active exactly N days after their first day', async () => {
    const insights = await load([
      row('a', '2026-11-10'),
      row('a', '2026-11-11'),
      row('a', '2026-11-12'),
      row('b', '2026-11-10'),
      row('b', '2026-11-12')
    ]);
    const [d1, d2, d3] = insights?.dailyRetention ?? [];

    expect(d1).toEqual({ day: 1, eligible: 2, retained: 1, rate: 50 });
    expect(d2).toEqual({ day: 2, eligible: 2, retained: 2, rate: 100 });
    expect(d3).toEqual({ day: 3, eligible: 2, retained: 0, rate: 0 });
  });

  it('leaves out installs too young to have reached day N', async () => {
    const insights = await load([row('old', '2026-11-10'), row('old', '2026-11-11'), row('new', '2026-12-05')]);

    expect(insights?.dailyRetention[0]).toEqual({ day: 1, eligible: 1, retained: 1, rate: 100 });
  });

  it('does not count installs first seen before the range as new', async () => {
    const insights = await load([row('veteran', '2026-10-01'), row('veteran', '2026-11-10'), row('veteran', '2026-11-11')]);

    expect(insights?.dailyRetention[0].eligible).toBe(0);
  });

  it('covers day 1 to 30 and reports rate 0 with nobody eligible', async () => {
    const insights = await load([]);

    expect(insights?.dailyRetention).toHaveLength(30);
    expect(insights?.dailyRetention[0]).toEqual({ day: 1, eligible: 0, retained: 0, rate: 0 });
  });
});

describe('weekly cohorts', () => {
  it('groups installs by the Monday of their first week and tracks 4 weeks', async () => {
    const insights = await load([
      row('a', '2026-11-10'),
      row('a', '2026-11-18'),
      row('a', '2026-11-26'),
      row('b', '2026-11-11'),
      row('b', '2026-11-19')
    ]);
    const cohort = insights?.weeklyCohorts.find((entry) => entry.week === '2026-11-09');

    expect(cohort?.installs).toBe(2);
    expect(cohort?.cells.map((cell) => cell.rate)).toEqual([100, 50, null, null]);
  });

  it('leaves a cell empty until that week is over', async () => {
    const insights = await load([row('a', '2026-11-30')]);
    const cohort = insights?.weeklyCohorts.find((entry) => entry.week === '2026-11-30');

    expect(cohort?.cells.map((cell) => cell.rate)).toEqual([null, null, null, null]);
  });

  it('lists every cohort week of the range, oldest first', async () => {
    const insights = await load([]);

    expect(insights?.weeklyCohorts.map((entry) => entry.week)).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
  });
});

describe('failure', () => {
  it('returns null and logs when the source throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const insights = await loadInsights(pagedInsights(async () => Promise.reject(new Error('down'))), RANGE, NOW, ALL_PARTS);

    expect(insights).toBeNull();
    expect(error).toHaveBeenCalled();
  });
});

describe('paged source windows', () => {
  it('asks for 30 days before the range for retention', async () => {
    const activity = vi.fn(async () => []);
    await loadInsights(pagedInsights(activity), RANGE, NOW, [InsightPart.Retention]);

    expect(activity).toHaveBeenCalledWith('2026-10-07');
  });

  it('asks only for the last 30 minutes for active now', async () => {
    const activity = vi.fn(async () => []);
    await loadInsights(pagedInsights(activity), RANGE, NOW, [InsightPart.ActiveNow]);

    expect(activity).toHaveBeenCalledWith('2026-12-05T09:30:00.000Z');
  });

  it('asks from the start of the range for countries', async () => {
    const activity = vi.fn(async () => []);
    await loadInsights(pagedInsights(activity), RANGE, NOW, [InsightPart.Countries]);

    expect(activity).toHaveBeenCalledWith('2026-11-06');
  });
});

describe('parts', () => {
  it('only asks the source for the parts a page shows', async () => {
    const insights = await loadInsights(source({ activeNow: async () => ({ count: 4, minutes: [{ ago: 0, installs: 4 }] }) }), RANGE, NOW, [InsightPart.ActiveNow]);

    expect(insights?.activeNow.count).toBe(4);
    expect(insights?.activeNow.series.at(-1)).toBe(4);
    expect(insights?.countries).toEqual([]);
  });

  it('shapes the raw counts of a sql source like the paged one', async () => {
    const insights = await loadInsights(
      source({
        countries: async () => [
          { country: null, installs: 1 },
          { country: 'IT', installs: 3 }
        ],
        cohorts: async () => ({
          raw: {
            firsts: [{ day: '2026-11-10', installs: 2 }],
            retained: [{ offset: 1, installs: 1 }],
            weekActive: [{ week: '2026-11-09', offset: 1, installs: 1 }]
          },
          filters: DEFAULT_FILTERS,
          extended: true,
          internal: true
        })
      }),
      RANGE,
      NOW,
      [InsightPart.Countries, InsightPart.Retention]
    );

    expect(insights?.countries).toEqual([
      { country: 'IT', installs: 3, share: 75 },
      { country: 'Unknown', installs: 1, share: 25 }
    ]);
    expect(insights?.dailyRetention[0]).toEqual({ day: 1, eligible: 2, retained: 1, rate: 50 });
    expect(insights?.weeklyCohorts.find((entry) => entry.week === '2026-11-09')?.cells[0]).toEqual({ week: 1, rate: 50 });
  });
});

describe('filters', () => {
  const asked = vi.fn();
  const filtered = { ...DEFAULT_FILTERS, entry: 'edit' };
  const raw = { firsts: [], retained: [], weekActive: [] };

  it('passes the requested filters to the source and reports what it applied', async () => {
    asked.mockResolvedValue({ raw, filters: filtered, extended: true, internal: true });

    const insights = await loadInsights(source({ cohorts: asked }), RANGE, NOW, [InsightPart.Retention], filtered);

    expect(asked).toHaveBeenCalledWith(RANGE, '2026-12-05', filtered, InternalScope.Exclude);
    expect(insights?.retention).toEqual({ requested: filtered, applied: filtered, extended: true, internal: true });
  });

  it('reports the defaults as applied when the source could not filter', async () => {
    asked.mockResolvedValue({ raw, filters: DEFAULT_FILTERS, extended: false, internal: false });

    const insights = await loadInsights(source({ cohorts: asked }), RANGE, NOW, [InsightPart.Retention], filtered);

    expect(insights?.retention).toEqual({ requested: filtered, applied: DEFAULT_FILTERS, extended: false, internal: false });
  });

  it('asks the paged source for the defaults only and says so', async () => {
    const insights = await loadInsights(pagedInsights(async () => []), RANGE, NOW, [InsightPart.Retention], filtered);

    expect(insights?.retention).toEqual({ requested: filtered, applied: DEFAULT_FILTERS, extended: false, internal: false });
  });
});

describe('activated retention', () => {
  const week = (installs: number) => ({ week: '2026-11-09', offset: 1, installs });
  const withCohorts = (over: Partial<InsightsSource>) => source({ cohorts: async () => ({ raw, filters: DEFAULT_FILTERS, extended: true, internal: true }), ...over });
  const raw = { firsts: [{ day: '2026-11-10', installs: 10 }], retained: [], weekActive: [week(4), { week: '2026-11-09', offset: 8, installs: 1 }] };

  it('asks for the weekly counts and shapes cohorts for weeks 1 to 4, 8 and 12 by what the range has outlived', async () => {
    const asked = vi.fn().mockResolvedValue({ raw, internal: true });
    const wide = { preset: '90d', from: '2026-09-07', to: '2026-12-05' } as const;

    const insights = await loadInsights(withCohorts({ activated: asked }), wide, NOW, [InsightPart.Retention]);

    expect(asked).toHaveBeenCalledWith(wide, '2026-12-05', InternalScope.Exclude);
    expect(insights?.activated?.weeks).toEqual([1, 2, 3, 4, 8, 12]);
    expect(insights?.activated?.internal).toBe(true);
  });

  it('gives each cohort the rate of every week, empty until that week is over', async () => {
    const asked = vi.fn().mockResolvedValue({ raw, internal: true });
    const wide = { preset: '90d', from: '2026-09-07', to: '2026-12-05' } as const;

    const insights = await loadInsights(withCohorts({ activated: asked }), wide, NOW, [InsightPart.Retention]);
    const cohort = insights?.activated?.cohorts.find((entry) => entry.week === '2026-11-09');

    expect(cohort?.installs).toBe(10);
    expect(cohort?.cells.map((cell) => [cell.week, cell.rate])).toEqual([[1, 40], [2, 0], [3, null], [4, null], [8, null], [12, null]]);
  });

  it('keeps weeks 8 and 12 out of a short range', async () => {
    const asked = vi.fn().mockResolvedValue({ raw, internal: false });

    const insights = await loadInsights(withCohorts({ activated: asked }), RANGE, NOW, [InsightPart.Retention]);

    expect(insights?.activated?.weeks).toEqual([1, 2, 3, 4]);
  });

  it('is null when the source cannot count it', async () => {
    const insights = await loadInsights(withCohorts({ activated: async () => null }), RANGE, NOW, [InsightPart.Retention]);

    expect(insights?.activated).toBeNull();
  });

  it('is not asked for on a page without retention', async () => {
    const insights = await loadInsights(source({ countries: async () => [] }), RANGE, NOW, [InsightPart.Countries]);

    expect(insights?.activated).toBeNull();
  });
});

describe('internal devices', () => {
  it('passes the scope to countries', async () => {
    const countries = vi.fn().mockResolvedValue([]);

    await loadInsights(source({ countries }), RANGE, NOW, [InsightPart.Countries]);

    expect(countries).toHaveBeenCalledWith(RANGE, InternalScope.Exclude);
  });

  it('passes the scope that was asked for', async () => {
    const countries = vi.fn().mockResolvedValue([]);

    await loadInsights(source({ countries }), RANGE, NOW, [InsightPart.Countries], DEFAULT_FILTERS, InternalScope.Include);

    expect(countries).toHaveBeenCalledWith(RANGE, InternalScope.Include);
  });
});
