import { ADMIN_HOME, adminHref } from '$lib/admin/pages';
import { isoDay, shiftDay, type StatsRange } from './stats-range';
import { readHeader } from './traffic-header-load';
import { dailyPoints, deltaOf, DEFAULT_PERIOD, Period, PERIOD_PARAM, periodOf, periodWindows, type DayPoint, type Delta } from './traffic-header';
import { weeklySeries, type Metric, type Series, type Weekly } from './traffic-growth';
import { SITES, TRAFFIC_TOKEN_ENV, Site } from './traffic-sites';
import { TrafficStatus, type TrafficDim, type TrafficResult, type TrafficRow, type TrafficSource } from './traffic-vercel';

export const TRAFFIC_HREF = `${ADMIN_HOME}/traffic`;

type Ranked = { name: string; visitors: number; pageviews: number };

type Notice = { label: string; state: TrafficStatus.Disabled | TrafficStatus.Failed };

type Chip = { id: Site; label: string; selected: boolean; href: string };

type MetricToggle = { id: Metric; label: string; active: boolean; href: string };

type PeriodToggle = { id: Period; label: string; active: boolean; href: string };

type Tile = MetricToggle & { value: number; delta: Delta };

type Header = { periods: PeriodToggle[]; tiles: Tile[]; points: DayPoint[] };

export type TrafficData =
  | { status: 'no-token'; envVar: string }
  | {
      status: 'ok';
      metric: Metric;
      metrics: MetricToggle[];
      sites: Chip[];
      notices: Notice[];
      header: Header | null;
      series: Series | null;
      pages: Ranked[] | null;
      referrers: Ranked[] | null;
      countries: { country: string; installs: number; share: number }[] | null;
      devices: Ranked[] | null;
    };

const MIN_WEEKS = 12;
const DAYS_PER_WEEK = 7;
const MONDAY_OFFSET = 6;
const PERCENT = 100;
const TOP_LIMIT = 10;
const DIRECT = 'Direct';
const UNKNOWN = 'Unknown';
const SITES_PARAM = 'sites';
const METRIC_PARAM = 'metric';
const DEFAULT_SITES = SITES.map((site) => site.id);
const DEFAULT_METRIC: Metric = 'visitors';
const START_OF_DAY = 'T00:00:00.000Z';
const END_OF_DAY = 'T23:59:59.999Z';
const DAY_LENGTH = 10;

const METRICS: { id: Metric; label: string }[] = [
  { id: 'visitors', label: 'Visitors' },
  { id: 'pageviews', label: 'Pageviews' }
];

const TILES: { id: Metric; label: string }[] = [
  { id: 'visitors', label: 'Visitors' },
  { id: 'pageviews', label: 'Page views' }
];

const PERIODS: { id: Period; label: string }[] = [
  { id: Period.Last7, label: 'Last 7 days' },
  { id: Period.ThisWeek, label: 'This week' },
  { id: Period.Last30, label: 'Last 30 days' }
];

const LISTS = { pages: 'requestPath', referrers: 'referrerHostname', countries: 'country', devices: 'deviceType' } as const satisfies Record<string, TrafficDim>;

const NAMES: Partial<Record<TrafficDim, (key: string) => string>> = { referrerHostname: (key) => key || DIRECT };

const weekStart = (day: string) => shiftDay(day, -((new Date(day).getUTCDay() + MONDAY_OFFSET) % DAYS_PER_WEEK));

function chartWeeks(range: StatsRange) {
  const last = weekStart(range.to);
  const first = [weekStart(range.from), shiftDay(last, -(MIN_WEEKS - 1) * DAYS_PER_WEEK)].sort()[0];
  const weeks: string[] = [];

  for (let day = first; day <= last; day = shiftDay(day, DAYS_PER_WEEK)) {
    weeks.push(day);
  }

  return weeks;
}

const weeklyOf = (grid: string[], rows: TrafficRow[]): Weekly => {
  const byDay = new Map(rows.map((row) => [row.key.slice(0, DAY_LENGTH), row]));

  return grid.map((day) => ({ day, visitors: byDay.get(day)?.visitors ?? 0, pageviews: byDay.get(day)?.pageviews ?? 0 }));
};

function sumWeeks(grid: string[], all: Weekly[]): Weekly {
  return grid.map((day, index) => ({
    day,
    visitors: all.reduce((sum, weeks) => sum + weeks[index].visitors, 0),
    pageviews: all.reduce((sum, weeks) => sum + weeks[index].pageviews, 0)
  }));
}

function selectedSites(params: URLSearchParams) {
  const asked = (params.get(SITES_PARAM) ?? '').split(',');
  const own = SITES.filter((site) => asked.includes(site.id)).map((site) => site.id);

  return own.length ? own : DEFAULT_SITES;
}

function metricOf(params: URLSearchParams): Metric {
  return METRICS.find((entry) => entry.id === params.get(METRIC_PARAM))?.id ?? DEFAULT_METRIC;
}

function hrefOf(search: string, sites: Site[], metric: Metric, period: Period) {
  const base = adminHref(TRAFFIC_HREF, search);
  const extra = [
    sites.join() === DEFAULT_SITES.join() ? '' : `${SITES_PARAM}=${sites.join()}`,
    metric === DEFAULT_METRIC ? '' : `${METRIC_PARAM}=${metric}`,
    period === DEFAULT_PERIOD ? '' : `${PERIOD_PARAM}=${period}`
  ].filter(Boolean);

  return extra.length ? `${base}${base.includes('?') ? '&' : '?'}${extra.join('&')}` : base;
}

function toggled(selected: Site[], id: Site) {
  const next = selected.includes(id) ? selected.filter((site) => site !== id) : [...selected, id];

  return next.length ? SITES.filter((site) => next.includes(site.id)).map((site) => site.id) : selected;
}

function ranked(dim: TrafficDim, rows: TrafficRow[], metric: Metric): Ranked[] {
  const name = NAMES[dim] ?? ((key: string) => key || UNKNOWN);
  const summed = new Map<string, Ranked>();

  for (const row of rows) {
    const own = name(row.key);
    const entry = summed.get(own) ?? { name: own, visitors: 0, pageviews: 0 };
    summed.set(own, { name: own, visitors: entry.visitors + row.visitors, pageviews: entry.pageviews + row.pageviews });
  }

  return [...summed.values()].sort((a, b) => b[metric] - a[metric]).slice(0, TOP_LIMIT);
}

function countries(rows: Ranked[], metric: Metric) {
  const total = rows.reduce((sum, row) => sum + row[metric], 0);

  return rows.map((row) => ({ country: row.name, installs: row[metric], share: Math.round((row[metric] / total) * PERCENT) }));
}

async function lists(source: TrafficSource, projectIds: string[], range: StatsRange, metric: Metric) {
  const since = `${range.from}${START_OF_DAY}`;
  const until = `${range.to}${END_OF_DAY}`;
  const entries = Object.entries(LISTS);
  const asked = entries.flatMap(([, by]) => projectIds.map((projectId) => ({ by, request: source.visits({ projectId, by, since, until, limit: TOP_LIMIT }) })));
  const answers = await Promise.all(asked.map(async (item) => ({ by: item.by, result: await item.request })));

  const rowsOf = (by: TrafficDim) => answers.filter((answer) => answer.by === by).flatMap((answer) => (answer.result.status === TrafficStatus.Ok ? answer.result.rows : []));
  const own = Object.fromEntries(entries.map(([name, by]) => [name, ranked(by, rowsOf(by), metric)]));

  return { pages: own.pages, referrers: own.referrers, countries: countries(own.countries, metric), devices: own.devices };
}

const totalOf = (sites: TrafficRow[][], metric: Metric) => sites.flat().reduce((sum, row) => sum + row[metric], 0);

async function headerOf(source: TrafficSource, projectIds: string[], today: string, metric: Metric, period: Period, links: (metric: Metric, period: Period) => string): Promise<Header> {
  const { current, previous } = periodWindows(period, today);
  const reads = await readHeader(source, projectIds, current, previous);

  return {
    periods: PERIODS.map((entry) => ({ ...entry, active: entry.id === period, href: links(metric, entry.id) })),
    tiles: TILES.map((entry) => {
      const value = totalOf(reads.current, entry.id);

      return { ...entry, value, delta: deltaOf(value, totalOf(reads.previous, entry.id)), active: entry.id === metric, href: links(entry.id, period) };
    }),
    points: dailyPoints(reads.daily, current, today, metric)
  };
}

const NO_LISTS = { pages: null, referrers: null, countries: null, devices: null };

const noticeOf = (label: string, result: TrafficResult): Notice | null => {
  if (result.status === TrafficStatus.Ok) {
    return null;
  }

  return { label, state: result.status === TrafficStatus.Disabled ? TrafficStatus.Disabled : TrafficStatus.Failed };
};

export async function loadTraffic(source: TrafficSource, range: StatsRange, search: string, today = isoDay(new Date())): Promise<TrafficData> {
  const params = new URLSearchParams(search);
  const selected = selectedSites(params);
  const metric = metricOf(params);
  const period = periodOf(params);
  const chosen = SITES.filter((site) => selected.includes(site.id));
  const grid = chartWeeks(range);
  const since = `${grid[0]}${START_OF_DAY}`;
  const until = `${range.to}${END_OF_DAY}`;
  const results = await Promise.all(chosen.map((site) => source.visits({ projectId: site.projectId, by: 'week', since, until })));

  if (results.every((result) => result.status === TrafficStatus.NoToken)) {
    return { status: 'no-token', envVar: TRAFFIC_TOKEN_ENV };
  }

  const live = chosen.filter((_, index) => results[index].status === TrafficStatus.Ok);
  const weeks = results.flatMap((result) => (result.status === TrafficStatus.Ok ? [weeklyOf(grid, result.rows)] : []));
  const liveIds = live.map((site) => site.projectId);
  const header = live.length ? await headerOf(source, liveIds, today, metric, period, (nextMetric, nextPeriod) => hrefOf(search, selected, nextMetric, nextPeriod)) : null;
  const own = live.length ? await lists(source, liveIds, range, metric) : NO_LISTS;

  return {
    status: 'ok',
    metric,
    metrics: METRICS.map((entry) => ({ ...entry, active: entry.id === metric, href: hrefOf(search, selected, entry.id, period) })),
    sites: SITES.map((site) => ({ id: site.id, label: site.label, selected: selected.includes(site.id), href: hrefOf(search, toggled(selected, site.id), metric, period) })),
    notices: chosen.flatMap((site, index) => noticeOf(site.label, results[index]) ?? []),
    header,
    series: live.length ? weeklySeries(sumWeeks(grid, weeks), metric, range.to) : null,
    ...own
  };
}
