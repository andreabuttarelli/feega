import { parseInternal, type InternalScope } from '$lib/admin/internal-scope';
import { parseFilters } from '$lib/admin/retention-filters';
import { AdminExtra, pageEntry, type AdminPage } from '$lib/admin/pages';
import { billingMetrics, type BillingSource } from './billing-metrics';
import { InsightPart, loadInsights, type InsightsSource } from './stats-insights';
import { ADOPTION_METRICS, GROWTH_METRICS, GrowthMetric, NOT_TRACKED, REACH_METRICS, loadGrowth, type GrowthSource } from './stats-growth';
import { sandboxCostOf, type SandboxCostSource } from './sandbox-cost';
import { loadProjects, type ProjectsSource } from './stats-projects';
import { isoDay, type StatsRange } from './stats-range';
import { loadTraffic } from './stats-traffic';
import type { TrafficSource } from './traffic-vercel';
import { loadStats, type StatsSource } from './stats';
import { loadCollab, type CollabSource } from './stats-collab';

export type PageSources = { stats: StatsSource; insights: InsightsSource; growth: GrowthSource; billing: BillingSource; projects: ProjectsSource; traffic: TrafficSource; sandbox?: SandboxCostSource; collab?: CollabSource; search: string; now: Date };

const MONTH_LOOKBACK_DAYS = 31;
const MS_PER_DAY = 86_400_000;

const INSIGHT_PARTS = [
  [AdminExtra.InsightsActive, InsightPart.ActiveNow],
  [AdminExtra.InsightsCountries, InsightPart.Countries],
  [AdminExtra.InsightsRetention, InsightPart.Retention]
] as const;

async function billing(source: BillingSource, range: StatsRange, now: Date) {
  try {
    return billingMetrics(await source.snapshot(), range, now);
  } catch (error) {
    console.error('admin stats: billing failed', error);
    return null;
  }
}

async function sandbox(source: SandboxCostSource | undefined, now: Date) {
  if (!source) {
    return null;
  }

  try {
    return sandboxCostOf(await source.sessionsSince(now.getTime() - MONTH_LOOKBACK_DAYS * MS_PER_DAY), now.getTime());
  } catch {
    return null;
  }
}

async function traffic(sources: PageSources, range: StatsRange) {
  try {
    return await loadTraffic(sources.traffic, range, sources.search, isoDay(sources.now));
  } catch (error) {
    console.error('admin stats: traffic failed', error);
    return null;
  }
}

async function reach(source: GrowthSource, range: StatsRange, scope: InternalScope) {
  const results = await loadGrowth(source, REACH_METRICS, range, scope);
  if (results.some((result) => result.series === null)) {
    return null;
  }

  const everOf = (metric: GrowthMetric) => results.find((result) => result.metric === metric)?.ever ?? 0;

  return { installs: everOf(GrowthMetric.Installs), devices: everOf(GrowthMetric.Devices) };
}

async function internalOf(source: InsightsSource, scope: InternalScope) {
  try {
    return { scope, ready: await source.internalReady() };
  } catch {
    return { scope, ready: false };
  }
}

export async function loadAdminPage(page: AdminPage, range: StatsRange, sources: PageSources) {
  const { stats, extras, internal } = pageEntry(page);
  const params = new URLSearchParams(sources.search);
  const scope = parseInternal(params);
  const wants = (extra: AdminExtra) => extras.includes(extra);

  const parts = INSIGHT_PARTS.filter(([extra]) => wants(extra)).map(([, part]) => part);
  const slowBilling = wants(AdminExtra.Billing) ? billing(sources.billing, range, sources.now) : null;
  const slowTraffic = wants(AdminExtra.Traffic) ? traffic(sources, range) : null;
  const slowSandbox = wants(AdminExtra.Billing) ? sandbox(sources.sandbox, sources.now) : null;

  const slowCollab = wants(AdminExtra.Collaboration) && sources.collab ? loadCollab(sources.collab, range, sources.now) : null;

  const [own, insights, growth, adoption, projects, reached, internalState] = await Promise.all([
    loadStats(sources.stats, stats),
    parts.length > 0 ? loadInsights(sources.insights, range, sources.now, parts, parseFilters(params), scope) : null,
    wants(AdminExtra.Growth) ? loadGrowth(sources.growth, GROWTH_METRICS, range, scope) : null,
    wants(AdminExtra.Adoption) ? loadGrowth(sources.growth, ADOPTION_METRICS, range, scope) : null,
    wants(AdminExtra.Projects) ? loadProjects(sources.projects) : null,
    wants(AdminExtra.Reach) ? reach(sources.growth, range, scope) : null,
    internal ? internalOf(sources.insights, scope) : null
  ]);

  return { ...own, insights, growth, adoption, notTracked: adoption ? NOT_TRACKED : null, billing: slowBilling, sandbox: slowSandbox, projects, reach: reached, traffic: slowTraffic, collab: slowCollab, internal: internalState };
}
