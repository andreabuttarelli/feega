import { excludesInternal } from '$lib/admin/internal-scope';
import type { StickinessRaw } from '$lib/admin/stickiness';
import { ACTIVATED_FILTERS, activatedArgs, rawArgs } from '$lib/admin/retention-activated';
import { DEFAULT_FILTERS, rpcArgs } from '$lib/admin/retention-filters';
import { isMissingFunction, noFunction } from './fallback';
import { GrowthMetric, type DayCount, type GrowthSource } from './stats-growth';
import type { ActiveNowRaw, ActivatedResult, CohortRaw, CohortResult, CountryRaw, InsightsSource } from './stats-insights';
import { projectsFromSummary, type ProjectsSource, type ProjectsSummary } from './stats-projects';

export type Rpc = <T>(fn: string, args?: Record<string, unknown>) => Promise<T>;

type Rung<T> = { fn: string; args: Record<string, unknown>; shape: (raw: never) => T };

const ladder = (rpc: Rpc) => {
  const gone = new Set<string>();

  return async <T>(rungs: Rung<T>[]): Promise<T | null> => {
    for (const { fn, args, shape } of rungs) {
      if (gone.has(fn)) {
        continue;
      }

      try {
        return shape((await rpc(fn, args)) as never);
      } catch (error) {
        if (!isMissingFunction(error)) {
          throw error;
        }

        gone.add(fn);
      }
    }

    return null;
  };
};

const rung = <T, R = T>(fn: string, args: Record<string, unknown>, shape: (raw: R) => T = (raw) => raw as unknown as T): Rung<T> => ({ fn, args, shape: shape as (raw: never) => T });

const GROWTH_WITH_INTERNAL = [GrowthMetric.Installs, GrowthMetric.Devices, GrowthMetric.FirstEdits, GrowthMetric.SignIns];

export const sqlInsights = (rpc: Rpc): InsightsSource => {
  const first = ladder(rpc);

  return {
    activeNow: (now) => rpc<ActiveNowRaw>('admin_active_now', { p_now: now.toISOString() }),

    stickiness: (now, scope) => rpc<StickinessRaw[]>('admin_stickiness', { p_now: now.toISOString(), p_exclude_internal: excludesInternal(scope) }).then((rows) => rows.map((row) => ({ ...row, dau: Number(row.dau), wau: Number(row.wau), mau: Number(row.mau) }))).catch(() => null),

    countries: async (range, scope) => {
      const window = { p_from: range.from, p_to: range.to };
      const rungs = [rung<CountryRaw[]>('admin_countries', window)];
      const found = await first(excludesInternal(scope) ? [rung<CountryRaw[]>('admin_countries_v2', { ...window, p_exclude_internal: true }), ...rungs] : rungs);

      return found ?? Promise.reject(noFunction('admin_countries'));
    },

    cohorts: async (range, today, filters, scope): Promise<CohortResult> => {
      const window = { p_from: range.from, p_to: range.to, p_today: today };
      const found = await first<CohortResult>([
        rung('admin_retention_v3', { ...window, ...rawArgs(filters, scope) }, (raw: CohortRaw) => ({ raw, filters, extended: true, internal: true })),
        rung('admin_retention_v2', { ...window, ...rpcArgs(filters) }, (raw: CohortRaw) => ({ raw, filters, extended: true, internal: false })),
        rung('admin_retention', window, (raw: CohortRaw) => ({ raw, filters: DEFAULT_FILTERS, extended: false, internal: false }))
      ]);

      return found ?? Promise.reject(noFunction('admin_retention'));
    },

    activated: (range, today, scope) => {
      const window = { p_from: range.from, p_to: range.to, p_today: today };

      return first<ActivatedResult>([
        rung('admin_retention_v3', { ...window, ...activatedArgs(scope) }, (raw: CohortRaw) => ({ raw, internal: true })),
        rung('admin_retention_v2', { ...window, ...rpcArgs(ACTIVATED_FILTERS) }, (raw: CohortRaw) => ({ raw, internal: false }))
      ]);
    },

    internalReady: async () => {
      const found = await first<boolean>([rung('admin_internal_devices_overview', {}, () => true)]).catch(() => null);

      return found === true;
    }
  };
};

export const sqlGrowth = (rpc: Rpc): GrowthSource => {
  const first = ladder(rpc);

  return {
    firstDays: async (metric: GrowthMetric, scope) => {
      const shape = (rows: { day: string; installs: number }[]) => rows.map((row) => ({ day: row.day, count: row.installs }));
      const plain = rung('admin_growth_first_days', { p_metric: metric }, shape);
      const wants = excludesInternal(scope) && GROWTH_WITH_INTERNAL.includes(metric);
      const found = await first<DayCount[]>(wants ? [rung('admin_growth_first_days_v2', { p_metric: metric, p_exclude_internal: true }, shape), plain] : [plain]);

      return found ?? Promise.reject(noFunction('admin_growth_first_days'));
    }
  };
};

export const sqlProjects = (rpc: Rpc): ProjectsSource => ({
  summary: async () => projectsFromSummary(await rpc<ProjectsSummary>('admin_projects_summary'))
});
