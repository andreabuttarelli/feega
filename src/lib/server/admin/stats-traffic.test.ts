import { describe, expect, it, vi } from 'vitest';
import { loadTraffic } from './stats-traffic';
import { parseRange } from './stats-range';
import { SITES } from './traffic-sites';
import { TrafficStatus, type TrafficQuery, type TrafficResult, type TrafficSource } from './traffic-vercel';

const NOW = new Date('2026-12-05T10:00:00Z');
const RANGE = parseRange(new URLSearchParams('range=30d'), NOW);

const ok = (rows: [string, number, number][]): TrafficResult => ({ status: TrafficStatus.Ok, rows: rows.map(([key, visitors, pageviews]) => ({ key, visitors, pageviews })) });

const project = (id: string) => SITES.find((site) => site.id === id)!.projectId;

type Answer = (query: TrafficQuery) => TrafficResult;

function source(answers: Record<string, Answer>) {
  const visits = vi.fn(async (query: TrafficQuery) => {
    const answer = answers[query.projectId];
    return answer ? answer(query) : { status: TrafficStatus.Disabled as const };
  });

  return { source: { visits } as TrafficSource, visits };
}

const landing = (query: TrafficQuery) => {
  if (query.by === 'week') {
    return ok([
      ['2026-11-09T00:00:00.000Z', 100, 150],
      ['2026-11-16T00:00:00.000Z', 200, 300],
      ['2026-11-23T00:00:00.000Z', 400, 500],
      ['2026-11-30T00:00:00.000Z', 300, 400]
    ]);
  }
  if (query.by === 'requestPath') {
    return ok([['/', 40, 70], ['/pricing', 10, 12]]);
  }
  if (query.by === 'referrerHostname') {
    return ok([['', 30, 40], ['news.ycombinator.com', 20, 25]]);
  }
  if (query.by === 'country') {
    return ok([['IT', 30, 50], ['US', 10, 12]]);
  }

  return ok([['desktop', 35, 60], ['mobile', 15, 22], ['', 1, 1]]);
};

const app = (query: TrafficQuery) => {
  if (query.by === 'week') {
    return ok([['2026-11-16T00:00:00.000Z', 20, 30], ['2026-11-23T00:00:00.000Z', 100, 120], ['2026-11-30T00:00:00.000Z', 5, 8]]);
  }
  if (query.by === 'requestPath') {
    return ok([['/', 5, 6], ['/app', 50, 60]]);
  }
  if (query.by === 'country') {
    return ok([['IT', 10, 12], ['DE', 5, 6]]);
  }

  return ok([]);
};

const run = async (answers: Record<string, Answer>, search = '', range = RANGE) => {
  const { source: traffic, visits } = source(answers);
  const data = (await loadTraffic(traffic, range, search)) as any;

  return { data, visits };
};

const BOTH = { [project('landing')]: landing, [project('app')]: app };

describe('selected sites in the URL', () => {
  it('selects every site by default', async () => {
    const { data } = await run(BOTH);

    expect(data.sites.map((site: any) => [site.id, site.selected])).toEqual([['landing', true], ['app', true], ['docs', true], ['blog', true]]);
  });

  it('selects the sites listed, in the order of the site table, ignoring unknown ones', async () => {
    const { data } = await run(BOTH, 'sites=app,nope,landing,app');

    expect(data.sites.filter((site: any) => site.selected).map((site: any) => site.id)).toEqual(['landing', 'app']);
  });

  it('falls back to every site when nothing valid is listed', async () => {
    const { data } = await run(BOTH, 'sites=nope');

    expect(data.sites.filter((site: any) => site.selected).map((site: any) => site.id)).toEqual(['landing', 'app', 'docs', 'blog']);
  });

  it('reads only the selected sites', async () => {
    const { visits } = await run(BOTH, 'sites=app');

    expect(new Set(visits.mock.calls.map(([query]) => query.projectId))).toEqual(new Set([project('app')]));
  });

  it('links each chip to the selection with that site toggled, keeping range and metric', async () => {
    const { data } = await run(BOTH, 'range=90d&metric=pageviews&sites=landing&junk=1');
    const href = (id: string) => data.sites.find((site: any) => site.id === id).href;

    expect(href('app')).toBe('/app/admin/stats/traffic?range=90d&sites=landing,app&metric=pageviews');
    expect(href('docs')).toBe('/app/admin/stats/traffic?range=90d&sites=landing,docs&metric=pageviews');
  });

  it('keeps the last selected site selected', async () => {
    const { data } = await run(BOTH, 'sites=landing');

    expect(data.sites[0].href).toBe('/app/admin/stats/traffic?sites=landing');
  });

  it('drops the sites param when the selection is back to the default', async () => {
    const { data } = await run(BOTH, 'sites=landing,app,docs');

    expect(data.sites[3].href).toBe('/app/admin/stats/traffic');
    expect(data.sites[0].href).toBe('/app/admin/stats/traffic?sites=app,docs');
  });

  it('shows visitors unless pageviews are asked for, and links the toggle keeping the sites', async () => {
    const visitors = (await run(BOTH, 'sites=landing,app')).data;
    const views = (await run(BOTH, 'sites=landing,app&metric=pageviews')).data;

    expect(visitors.metric).toBe('visitors');
    expect(views.metric).toBe('pageviews');
    expect(visitors.metrics.map((entry: any) => [entry.id, entry.active, entry.href])).toEqual([
      ['visitors', true, '/app/admin/stats/traffic?sites=landing,app'],
      ['pageviews', false, '/app/admin/stats/traffic?sites=landing,app&metric=pageviews']
    ]);
  });
});

describe('weekly chart', () => {
  it('draws twelve weeks ending in the week of the range end, zero where there was no traffic', async () => {
    const { data } = await run({ [project('landing')]: landing });

    expect(data.series.points).toHaveLength(12);
    expect(data.series.points[0]).toMatchObject({ day: '2026-09-14', value: 0 });
    expect(data.series.points[11]).toMatchObject({ day: '2026-11-30', value: 300, partial: true });
  });

  it('reaches further back when the range is longer than twelve weeks', async () => {
    const wide = parseRange(new URLSearchParams('range=custom&from=2026-06-01&to=2026-12-05'), NOW);

    const { data } = await run({ [project('landing')]: landing }, '', wide);

    expect(data.series.points[0].day).toBe('2026-06-01');
  });

  it('asks for the whole chart window in one weekly call per selected site', async () => {
    const { visits } = await run(BOTH, 'sites=landing,app');

    const weekly = visits.mock.calls.map(([query]) => query).filter((query) => query.by === 'week');
    expect(weekly).toHaveLength(2);
    expect(weekly[0].since).toBe('2026-09-14T00:00:00.000Z');
    expect(weekly[0].until).toBe('2026-12-05T23:59:59.999Z');
  });

  it('sums the selected sites week by week', async () => {
    const { data } = await run(BOTH, 'sites=landing,app');

    expect(data.series.points.slice(-4).map((point: any) => point.value)).toEqual([100, 220, 500, 305]);
  });

  it('sums pageviews when asked', async () => {
    const { data } = await run(BOTH, 'sites=landing,app&metric=pageviews');

    expect(data.series.points.at(-2).value).toBe(620);
  });

  it('gives the growth, average and last full week of the summed sites', async () => {
    const { data } = await run(BOTH, 'sites=landing,app');

    expect(data.series).toMatchObject({ last: 500, change: 127, average: 273 });
    expect(data.series.avgGrowth).toBe(123.6);
    expect(data.series.points.slice(-4).map((point: any) => point.growth)).toEqual([null, 120, 127, null]);
  });
});

describe('sites without data', () => {
  it('names a selected site with analytics off and still sums the others', async () => {
    const { data } = await run({ [project('landing')]: landing }, 'sites=landing,docs');

    expect(data.notices).toEqual([{ label: 'Docs', state: 'disabled' }]);
    expect(data.series.points.at(-1).value).toBe(300);
  });

  it('has no chart when every selected site has analytics off', async () => {
    const { data } = await run({}, 'sites=docs,blog');

    expect(data.series).toBeNull();
    expect(data.pages).toBeNull();
    expect(data.notices.map((notice: any) => notice.state)).toEqual(['disabled', 'disabled']);
  });

  it('marks a site whose read failed and keeps the others', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { data } = await run({ [project('landing')]: landing, [project('app')]: () => ({ status: TrafficStatus.Failed }) }, 'sites=landing,app');

    expect(data.notices).toEqual([{ label: 'App', state: 'failed' }]);
    expect(data.series.points.at(-1).value).toBe(300);
    log.mockRestore();
  });
});

describe('top lists', () => {
  it('ranks pages, referrers, countries and devices for the selected site and range', async () => {
    const { data, visits } = await run({ [project('landing')]: landing });

    expect(data.pages).toEqual([{ name: '/', visitors: 40, pageviews: 70 }, { name: '/pricing', visitors: 10, pageviews: 12 }]);
    expect(data.referrers[0]).toEqual({ name: 'Direct', visitors: 30, pageviews: 40 });
    expect(data.countries).toEqual([{ country: 'IT', installs: 30, share: 75 }, { country: 'US', installs: 10, share: 25 }]);
    expect(data.devices[2]).toEqual({ name: 'Unknown', visitors: 1, pageviews: 1 });

    const lists = visits.mock.calls.map(([query]) => query).filter((query) => query.limit !== undefined);
    expect(lists).toHaveLength(4);
    expect(lists.every((query) => query.since === `${RANGE.from}T00:00:00.000Z` && query.until === `${RANGE.to}T23:59:59.999Z`)).toBe(true);
  });

  it('sums the same entry across the selected sites and re-ranks', async () => {
    const { data } = await run(BOTH, 'sites=landing,app');

    expect(data.pages).toEqual([
      { name: '/app', visitors: 50, pageviews: 60 },
      { name: '/', visitors: 45, pageviews: 76 },
      { name: '/pricing', visitors: 10, pageviews: 12 }
    ]);
    expect(data.countries.map((row: any) => [row.country, row.installs])).toEqual([['IT', 40], ['US', 10], ['DE', 5]]);
  });

  it('ranks by pageviews when asked', async () => {
    const { data } = await run(BOTH, 'sites=landing,app&metric=pageviews');

    expect(data.pages.map((row: any) => row.name)).toEqual(['/', '/app', '/pricing']);
  });
});

describe('without a token', () => {
  it('says the token is missing and names the variable', async () => {
    const traffic: TrafficSource = { visits: async () => ({ status: TrafficStatus.NoToken }) };

    const data = await loadTraffic(traffic, RANGE, '');

    expect(data).toEqual({ status: 'no-token', envVar: 'VERCEL_ANALYTICS_TOKEN' });
  });
});

describe('header', () => {
  const TODAY = '2026-12-05';
  const CURRENT_FROM = '2026-11-29';

  const header = (query: TrafficQuery) => {
    if (query.by === 'day') {
      return ok([['2026-12-03T00:00:00.000Z', 10, 12], ['2026-12-05T00:00:00.000Z', 6, 9]]);
    }
    if (query.by === 'deviceType') {
      const isCurrent = query.since.startsWith(CURRENT_FROM);

      return isCurrent ? ok([['desktop', 30, 70], ['mobile', 10, 20]]) : ok([['desktop', 20, 40], ['mobile', 10, 20]]);
    }

    return landing(query);
  };

  const headed = async (search = '') => {
    const { source: traffic, visits } = source({ [project('landing')]: header, [project('app')]: header });
    const data = (await loadTraffic(traffic, RANGE, search, TODAY)) as any;

    return { data, visits };
  };

  it('has visitors and page views tiles, no bounce rate', async () => {
    const { data } = await headed();

    expect(data.header.tiles.map((tile: any) => tile.id)).toEqual(['visitors', 'pageviews']);
  });

  it('totals the last 7 days over the selected sites and compares with the 7 days before', async () => {
    const { data } = await headed();
    const [visitors, views] = data.header.tiles;

    expect(visitors).toMatchObject({ value: 80, delta: { percent: 33, trend: 'up' } });
    expect(views).toMatchObject({ value: 180, delta: { percent: 50, trend: 'up' } });
  });

  it('reads the totals of each window with one call per site and window', async () => {
    const { visits } = await headed('sites=landing');

    const totals = visits.mock.calls.map(([query]) => query).filter((query) => query.by === 'deviceType' && query.limit === undefined);
    expect(totals.map((query) => [query.since, query.until])).toEqual([
      ['2026-11-29T00:00:00.000Z', '2026-12-05T23:59:59.999Z'],
      ['2026-11-22T00:00:00.000Z', '2026-11-28T23:59:59.999Z']
    ]);
  });

  it('draws one point per day of the period, today partial, from the daily reads', async () => {
    const { data } = await headed('sites=landing');

    expect(data.header.points.map((point: any) => [point.day, point.value, point.partial])).toEqual([
      ['2026-11-29', 0, false],
      ['2026-11-30', 0, false],
      ['2026-12-01', 0, false],
      ['2026-12-02', 0, false],
      ['2026-12-03', 10, false],
      ['2026-12-04', 0, false],
      ['2026-12-05', 6, true]
    ]);
  });

  it('charts the selected metric and underlines its tile', async () => {
    const { data } = await headed('sites=landing&metric=pageviews');

    expect(data.header.tiles.map((tile: any) => tile.active)).toEqual([false, true]);
    expect(data.header.points.at(-1).value).toBe(9);
  });

  it('is flat with no percent when the previous window had no traffic', async () => {
    const { source: traffic } = source({ [project('landing')]: (query) => (query.by === 'deviceType' && !query.since.startsWith(CURRENT_FROM) ? ok([]) : header(query)) });

    const data = (await loadTraffic(traffic, RANGE, 'sites=landing', TODAY)) as any;

    expect(data.header.tiles[0].delta).toEqual({ percent: null, trend: 'flat' });
  });

  it('offers the three periods, linking each keeping sites and metric', async () => {
    const { data } = await headed('sites=landing&metric=pageviews');

    expect(data.header.periods.map((period: any) => [period.id, period.active, period.href])).toEqual([
      ['7d', true, '/app/admin/stats/traffic?sites=landing&metric=pageviews'],
      ['week', false, '/app/admin/stats/traffic?sites=landing&metric=pageviews&period=week'],
      ['30d', false, '/app/admin/stats/traffic?sites=landing&metric=pageviews&period=30d']
    ]);
  });

  it('keeps the period when switching metric or site', async () => {
    const { data } = await headed('period=week');

    expect(data.header.tiles[1].href).toBe('/app/admin/stats/traffic?metric=pageviews&period=week');
    expect(data.sites[0].href).toBe('/app/admin/stats/traffic?sites=app,docs,blog&period=week');
  });

  it('runs this week from Monday', async () => {
    const { data } = await headed('period=week&sites=landing');

    expect(data.header.points.map((point: any) => point.day)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  });

  it('has no header when no site could be read', async () => {
    const { data } = await run({}, 'sites=docs,blog');

    expect(data.header).toBeNull();
  });
});
