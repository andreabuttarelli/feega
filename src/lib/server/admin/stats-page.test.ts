import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPage } from '$lib/admin/pages';
import { DEFAULT_FILTERS } from '$lib/admin/retention-filters';
import { projectsFromSummary } from './stats-projects';
import { loadAdminPage } from './stats-page';
import { parseRange } from './stats-range';
import { SITES } from './traffic-sites';
import { TrafficStatus } from './traffic-vercel';

const NOW = new Date('2026-12-05T10:00:00Z');

const source = {
  weekly: vi.fn(),
  retention: vi.fn(),
  funnel: vi.fn(),
  signups: vi.fn(),
  active: vi.fn(),
  onboarding: vi.fn(),
  features: vi.fn(),
  agents: vi.fn(),
  errors: vi.fn(),
  frameworks: vi.fn(),
  surfaces: vi.fn(),
  bySurface: vi.fn(),
  diffs: vi.fn(),
  editDims: vi.fn(),
  engagement: vi.fn()
};
const insightsSource = { activeNow: vi.fn(), countries: vi.fn(), cohorts: vi.fn(), activated: vi.fn(), internalReady: vi.fn() };
const growthSource = { firstDays: vi.fn() };
const billingSource = { snapshot: vi.fn() };
const projectsSource = { summary: vi.fn() };
const trafficSource = { visits: vi.fn() };

const SIGNUPS = [{ week: '2026-11-16', total: 7, confirmed: 5 }];
const FUNNEL = [
  { step: 'first_seen', installs: 20 },
  { step: 'project_detected', installs: 10 },
  { step: 'first_edit', installs: 5 },
  { step: 'returned_7d', installs: 1 }
];

const run = (page: AdminPage, query = '') => loadAdminPage(page, parseRange(new URLSearchParams(query), NOW), { stats: source, insights: insightsSource, growth: growthSource, billing: billingSource, projects: projectsSource, traffic: trafficSource, search: query, now: NOW }) as Promise<any>;

beforeEach(() => {
  source.weekly.mockReset().mockResolvedValue([{ week: '2026-11-16', editor: 'cursor', installs: 4 }]);
  source.retention.mockReset().mockResolvedValue([{ cohort: '2026-11-02', installs: 10, w1: 5, w2: 3, w4: 2, w8: 0 }]);
  source.funnel.mockReset().mockResolvedValue(FUNNEL);
  source.signups.mockReset().mockResolvedValue(SIGNUPS);
  source.active.mockReset().mockResolvedValue({ day: [{ period: '2026-11-24', installs: 18, signed_in: 4, anonymous: 14 }], week: [{ period: '2026-11-23', installs: 22, signed_in: 5, anonymous: 17 }] });
  source.onboarding.mockReset().mockResolvedValue([]);
  source.features.mockReset().mockResolvedValue([{ event: 'library_insert', events: 7, installs: 3 }]);
  source.agents.mockReset().mockResolvedValue([]);
  source.errors.mockReset().mockResolvedValue([]);
  source.frameworks.mockReset().mockResolvedValue([{ framework: 'next', styling: 'tailwind', installs: 6 }]);
  source.surfaces.mockReset().mockResolvedValue([]);
  source.bySurface.mockReset().mockResolvedValue([
    { editor: 'vscode', installs: 7, active_7d: 3 },
    { editor: 'cursor', installs: 1, active_7d: 1 },
    { editor: 'npx', installs: 60, active_7d: 20 },
    { editor: 'desktop', installs: 11, active_7d: 5 }
  ]);
  source.diffs.mockReset().mockResolvedValue([{ day: '2026-11-24', diffs: 40, manual: 30, ai: 10, reverted: 4, lines_added: 90, lines_removed: 30 }]);
  source.engagement.mockReset().mockResolvedValue([{ week: '2026-11-23', active: 80, returning_installs: 20, edits: 200, editors: 25 }]);
  source.editDims.mockReset().mockResolvedValue([
    { dim: 'prop_category', value: 'spacing', diffs: 12 },
    { dim: 'prop_category', value: 'color', diffs: 30 },
    { dim: 'target', value: 'text', diffs: 5 }
  ]);
  insightsSource.activeNow.mockReset().mockResolvedValue({ count: 1, minutes: [{ ago: 0, installs: 1 }] });
  insightsSource.countries.mockReset().mockResolvedValue([{ country: 'IT', installs: 1 }]);
  insightsSource.cohorts.mockReset().mockResolvedValue({ raw: { firsts: [], retained: [], weekActive: [] }, filters: DEFAULT_FILTERS, extended: true, internal: true });
  insightsSource.activated.mockReset().mockResolvedValue(null);
  insightsSource.internalReady.mockReset().mockResolvedValue(true);
  growthSource.firstDays.mockReset().mockResolvedValue([{ day: '2026-12-03', count: 1 }]);
  projectsSource.summary.mockReset().mockResolvedValue(projectsFromSummary({ empty: true, installs: 0, devices: 0, counts: [], perInstall: [], publicRepos: [] }));
  trafficSource.visits.mockReset().mockResolvedValue({ status: TrafficStatus.Disabled });
  billingSource.snapshot.mockReset().mockResolvedValue({ currency: 'eur', subscriptions: [], paidInvoices: [], failedPayments: [], refunds: [] });
});

describe('loading only what a page shows', () => {
  it('asks the source for the blocks of that page and nothing else', async () => {
    await run(AdminPage.Growth);

    expect(source.signups).toHaveBeenCalled();
    expect(source.weekly).not.toHaveBeenCalled();
    expect(source.active).not.toHaveBeenCalled();
    expect(insightsSource.countries).not.toHaveBeenCalled();
    expect(billingSource.snapshot).not.toHaveBeenCalled();
    expect(trafficSource.visits).not.toHaveBeenCalled();
  });

  it('reads the activity only for the pages that chart it', async () => {
    await run(AdminPage.Geography);

    expect(insightsSource.countries).toHaveBeenCalled();
    expect(source.signups).not.toHaveBeenCalled();
  });
});

describe('overview', () => {
  it('derives weekly returning share and edits per active install', async () => {
    const data = await run(AdminPage.Overview);

    expect(data.engagement).toEqual([{ week: '2026-11-23', active: 80, returning_installs: 20, returningShare: 25, edits: 200, editors: 25, editsPerInstall: 2.5 }]);
  });

  it('counts active installs on any event, split anonymous and signed in', async () => {
    const data = await run(AdminPage.Overview);

    expect(data.active.day[0]).toEqual({ period: '2026-11-24', installs: 18, signed_in: 4, anonymous: 14 });
    expect(data.active.week[0].installs).toBe(22);
  });

  it('adds the active now count for the requested range', async () => {
    const data = await run(AdminPage.Overview, 'range=7d');

    expect(data.insights.range.preset).toBe('7d');
    expect(data.insights.activeNow.count).toBe(1);
  });
});

describe('geography and realtime', () => {
  it('shows countries on geography without reading active now or cohorts', async () => {
    const data = await run(AdminPage.Geography);

    expect(data.insights.countries).toEqual([{ country: 'IT', installs: 1, share: 100 }]);
    expect(insightsSource.activeNow).not.toHaveBeenCalled();
    expect(insightsSource.cohorts).not.toHaveBeenCalled();
  });

  it('shows retention on its own page without reading countries', async () => {
    const data = await run(AdminPage.Retention);

    expect(data.insights.dailyRetention).toHaveLength(30);
    expect(insightsSource.cohorts).toHaveBeenCalled();
    expect(insightsSource.countries).not.toHaveBeenCalled();
  });

  it('answers the heavy sections as promises so the page shell renders first', async () => {
    const data = await run(AdminPage.Billing);

    expect(data.billing).toBeInstanceOf(Promise);
  });

  it('shows the rest of the page when the activity read fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    insightsSource.activeNow.mockRejectedValue(new Error('down'));

    const data = await run(AdminPage.Overview);

    expect(data.insights).toBeNull();
    expect(data.signups).toEqual(SIGNUPS);
    log.mockRestore();
  });
});

describe('retention', () => {
  it('derives retention percentages per weekly cohort and the funnel', async () => {
    const data = await run(AdminPage.Retention);

    expect(data.retention[0]).toMatchObject({ cohort: '2026-11-02', installs: 10, w1: 50, w2: 30, w4: 20, w8: 0 });
    expect(data.funnel).toEqual([
      { step: 'first_seen', installs: 20, percent: 100 },
      { step: 'project_detected', installs: 10, percent: 50 },
      { step: 'first_edit', installs: 5, percent: 25 },
      { step: 'returned_7d', installs: 1, percent: 5 }
    ]);
  });
});

describe('usage', () => {
  it('derives revert rate and manual versus AI share per day', async () => {
    const data = await run(AdminPage.Usage);

    expect(data.diffs[0]).toMatchObject({ day: '2026-11-24', diffs: 40, revertRate: 10, aiShare: 25 });
  });

  it('ranks property categories by diffs', async () => {
    const data = await run(AdminPage.Usage);

    expect(data.editDims.prop_category.map((row: { value: string }) => row.value)).toEqual(['color', 'spacing']);
    expect(data.editDims.target).toEqual([{ value: 'text', diffs: 5 }]);
  });

  it('groups installs and active users into extension, npx and desktop app', async () => {
    const data = await run(AdminPage.Usage);

    expect(data.bySurface).toEqual([
      { surface: 'Desktop app', installs: 11, active_7d: 5 },
      { surface: 'VS Code extension', installs: 8, active_7d: 4 },
      { surface: 'npx feega', installs: 60, active_7d: 20 }
    ]);
  });

  it('shows the other blocks when one fails and logs the failure', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    source.features.mockRejectedValue(new Error('function does not exist'));

    const data = await run(AdminPage.Usage);

    expect(data.features).toBeNull();
    expect(data.weekly).toHaveLength(1);
    expect(data.frameworks).toHaveLength(1);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('growth and adoption', () => {
  it('charts installs, devices, users and teams with a series each', async () => {
    const data = await run(AdminPage.Growth, 'range=7d');

    expect(data.growth.map((item: { metric: string }) => item.metric)).toEqual(['installs', 'devices', 'users', 'teams']);
    expect(data.growth[0].series).toHaveLength(7);
    expect(data.signups).toEqual(SIGNUPS);
  });

  it('charts the adoption firsts and lists what is not tracked', async () => {
    const data = await run(AdminPage.Adoption);

    expect(data.adoption.map((item: { metric: string }) => item.metric)).toEqual(['relayShares', 'collaborations', 'cloudProjects', 'firstEdits', 'signIns', 'githubConnections']);
    expect(data.notTracked.length).toBeGreaterThan(0);
  });
});

describe('the sandbox cost line', () => {
  const runWith = (sandbox?: { sessionsSince: () => Promise<unknown[]> }) =>
    loadAdminPage(AdminPage.Billing, parseRange(new URLSearchParams(''), NOW), { stats: source, insights: insightsSource, growth: growthSource, billing: billingSource, projects: projectsSource, traffic: trafficSource, search: '', now: NOW, sandbox } as never) as Promise<any>;

  it('reads the sandbox sessions on the billing page and works the cost out of them', async () => {
    const sessionsSince = vi.fn(async () => [{ orgId: 'org-a', startedAtMs: NOW.getTime() - 1000, stoppedAtMs: NOW.getTime(), costMicros: 5000, costIsWorstCase: false }]);

    const data = await runWith({ sessionsSince });

    expect(await data.sandbox).toMatchObject({ monthToDateMicros: 5000, sessions: 1 });
  });

  it('is absent when no sandbox source is wired, or when the table is not there yet', async () => {
    expect(await (await runWith()).sandbox).toBeNull();
    expect(await (await runWith({ sessionsSince: async () => { throw new Error('relation does not exist'); } })).sandbox).toBeNull();
  });

  it('is not read on the other pages', async () => {
    const sessionsSince = vi.fn(async () => []);

    await loadAdminPage(AdminPage.Overview, parseRange(new URLSearchParams(''), NOW), { stats: source, insights: insightsSource, growth: growthSource, billing: billingSource, projects: projectsSource, traffic: trafficSource, search: '', now: NOW, sandbox: { sessionsSince } } as never);

    expect(sessionsSince).not.toHaveBeenCalled();
  });
});

describe('billing', () => {
  it('works the metrics out of the billing snapshot', async () => {
    const data = await run(AdminPage.Billing, 'range=7d');
    const billing = await data.billing;

    expect(billing).toMatchObject({ mrrCents: 0, currency: 'eur' });
    expect(billing.revenue).toHaveLength(7);
  });

  it('shows nothing, not a failure page, when Stripe cannot be read', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    billingSource.snapshot.mockRejectedValue(new Error('no key'));

    expect(await (await run(AdminPage.Billing)).billing).toBeNull();
    log.mockRestore();
  });
});

describe('projects and devices', () => {
  it('loads the projects page from the projects source only', async () => {
    projectsSource.summary.mockResolvedValue(projectsFromSummary({ empty: false, installs: 1, devices: 1, counts: [{ dim: 'frameworks', value: 'next', installs: 1 }], perInstall: [], publicRepos: [] }));

    const data = await run(AdminPage.Projects);

    expect(data.projects.frameworks).toEqual([{ value: 'next', installs: 1 }]);
    expect(data.projects.distinct).toEqual({ installs: 1, devices: 1 });
    expect(source.signups).not.toHaveBeenCalled();
    expect(growthSource.firstDays).not.toHaveBeenCalled();
  });

  it('shows an empty projects page before the data exists', async () => {
    const data = await run(AdminPage.Projects);

    expect(data.projects.empty).toBe(true);
  });

  it('reads projects only for the projects page', async () => {
    await run(AdminPage.Overview);

    expect(projectsSource.summary).not.toHaveBeenCalled();
  });

  it('counts distinct installs and devices on the overview', async () => {
    growthSource.firstDays.mockImplementation(async (metric: string) => [{ day: '2026-12-03', count: metric === 'devices' ? 1 : 2 }]);

    const data = await run(AdminPage.Overview);

    expect(data.reach).toEqual({ installs: 2, devices: 1 });
  });

  it('charts devices next to installs on growth', async () => {
    const data = await run(AdminPage.Growth);

    expect(data.growth.map((item: { metric: string }) => item.metric)).toEqual(['installs', 'devices', 'users', 'teams']);
  });
});

describe('internal devices', () => {
  it('leaves them out unless the url says otherwise, on the pages that can', async () => {
    const data = await run(AdminPage.Geography);

    expect(insightsSource.countries).toHaveBeenCalledWith(expect.anything(), 'exclude');
    expect(data.internal).toEqual({ scope: 'exclude', ready: true });
  });

  it('takes them in when the url asks', async () => {
    await run(AdminPage.Geography, 'internal=include');

    expect(insightsSource.countries).toHaveBeenCalledWith(expect.anything(), 'include');
  });

  it('passes the scope to growth and to the reach tiles', async () => {
    await run(AdminPage.Overview, 'internal=include');

    expect(growthSource.firstDays).toHaveBeenCalledWith('installs', 'include');
  });

  it('says the list is not in the database yet', async () => {
    insightsSource.internalReady.mockResolvedValue(false);

    expect((await run(AdminPage.Growth)).internal).toEqual({ scope: 'exclude', ready: false });
  });

  it('does not ask about a page that does not use it', async () => {
    const data = await run(AdminPage.Billing);

    expect(data.internal).toBeNull();
    expect(insightsSource.internalReady).not.toHaveBeenCalled();
  });

});

describe('traffic', () => {
  it('reads Vercel analytics only for the traffic page', async () => {
    const data = await run(AdminPage.Traffic);

    expect(trafficSource.visits).toHaveBeenCalled();
    expect((await data.traffic).status).toBe('ok');
    expect(source.signups).not.toHaveBeenCalled();
  });

  it('builds the header for the day of the page clock, from the real traffic loader', async () => {
    trafficSource.visits.mockResolvedValue({ status: TrafficStatus.Ok, rows: [{ key: NOW.toISOString(), visitors: 3, pageviews: 5 }] });

    const traffic = await (await run(AdminPage.Traffic)).traffic;

    expect(traffic.header.points.at(-1)).toEqual({ day: NOW.toISOString().slice(0, 10), value: 3 * SITES.length, partial: true });
    expect(traffic.header.tiles.map((tile: any) => tile.label)).toEqual(['Visitors', 'Page views']);
  });

  it('shows the rest of the page when the traffic read breaks', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    trafficSource.visits.mockRejectedValue(new Error('down'));

    const data = await run(AdminPage.Traffic);

    expect(await data.traffic).toBeNull();
    log.mockRestore();
  });
});
