import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import { CollabMetric } from '$lib/admin/collab-metrics';
import Overview from './+page.svelte';
import Growth from './growth/+page.svelte';
import Adoption from './adoption/+page.svelte';
import Collaboration from './collaboration/+page.svelte';
import Geography from './geography/+page.svelte';
import Realtime from './realtime/+page.svelte';
import Retention from './retention/+page.svelte';
import Usage from './usage/+page.svelte';
import Devices from './devices/+page.svelte';
import Projects from './projects/+page.svelte';
import Billing from './billing/+page.svelte';
import Traffic from './traffic/+page.svelte';
import Sources from './sources/+page.svelte';

const RANGE = { preset: '7d', from: '2026-11-29', to: '2026-12-05' };
const days = ['2026-12-03', '2026-12-04', '2026-12-05'];

const INSIGHTS = {
  range: RANGE,
  countries: [
    { country: 'IT', installs: 8, share: 67 },
    { country: 'Unknown', installs: 4, share: 33 }
  ],
  activeNow: { count: 3, series: Array.from({ length: 30 }, (_, index) => (index === 29 ? 3 : 0)) },
  dailyRetention: Array.from({ length: 30 }, (_, index) => ({ day: index + 1, eligible: 10, retained: 3, rate: 30 })),
  activated: null,
  weeklyCohorts: [{ week: '2026-11-23', installs: 5, cells: [{ week: 1, rate: 40 }, { week: 2, rate: 20 }, { week: 3, rate: null }, { week: 4, rate: null }] }]
};

const growthOf = (metric: string, series: object[] | null = days.map((day, index) => ({ day, count: index, total: index * 2 }))) => ({ metric, ever: 9, inRange: 3, series });

const BILLING = {
  currency: 'eur',
  mrrCents: 12000,
  activeSubscriptions: 5,
  arpuCents: 2400,
  byPlan: [{ plan: 'Pro', subscriptions: 5, mrrCents: 12000 }],
  mrrTrend: days.map((day) => ({ day, mrrCents: 12000 })),
  movement: days.map((day) => ({ day, created: 1, cancelled: 0, churned: 0 })),
  revenue: days.map((day, index) => ({ day, cents: 1000, totalCents: 1000 * (index + 1) })),
  revenueInRangeCents: 3000,
  trials: { started: 4, ended: 2, converted: 1, conversionPercent: 50 },
  failed: { count: 2, cents: 1800 },
  refunded: { count: 1, cents: 400 }
};

const page = (component: typeof Overview | typeof Devices | typeof Sources, data: object) => render(component, { props: { data } as never }).body;

describe('overview', () => {
  const data = {
    active: {
      day: [
        { period: '2026-12-02', installs: 4, signed_in: 1, anonymous: 3 },
        { period: '2026-12-03', installs: 9, signed_in: 5, anonymous: 4 }
      ],
      week: [{ period: '2026-11-30', installs: 21, signed_in: 8, anonymous: 13 }]
    },
    signups: [{ week: '2026-11-30', total: 6, confirmed: 5 }],
    engagement: null,
    insights: INSIGHTS,
    reach: { installs: 40, devices: 31 }
  };

  it('shows installs and devices ever, side by side', () => {
    const body = page(Overview, data);

    expect(body).toMatch(/class="value[^"]*"[^>]*>40<\/span><span class="label[^>]*>Installs, ever/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>31<\/span><span class="label[^>]*>Devices, ever/);
  });

  it('shows the latest numbers as tiles, active now first', () => {
    const body = page(Overview, data);

    expect(body).toMatch(/class="value[^"]*"[^>]*>3<\/span><span class="label[^>]*>Active now/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>9<\/span><span class="label[^>]*>Active, latest day/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>21<\/span>/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>6<\/span>/);
  });

  it('renders a table row per period', () => {
    expect(page(Overview, data)).toMatch(/<td[^>]*>2026-12-03<\/td><td[^>]*>9<\/td><td[^>]*>5<\/td><td[^>]*>4<\/td>/);
  });

  it('says so when a table could not load, and shows no tiles', () => {
    const body = page(Overview, { active: null, signups: null, engagement: null, insights: null });

    expect(body).toContain("Couldn't load this table.");
    expect(body).not.toContain('class="tiles"');
  });
});

describe('growth', () => {
  it('draws a bar chart with a cumulative line for installs, users and teams', () => {
    const body = page(Growth, { growth: [growthOf('installs'), growthOf('devices'), growthOf('users'), growthOf('teams')], signups: null });

    expect(body.match(/<polyline/g)).toHaveLength(4);
    expect(body).toContain('Devices');
    expect(body).toContain('Installs');
    expect(body).toContain('Users');
    expect(body).toContain('Teams');
  });

  it('shows a muted empty state for a metric that failed', () => {
    const body = page(Growth, { growth: [growthOf('installs', null), growthOf('devices'), growthOf('users'), growthOf('teams')], signups: null });

    expect(body).toContain('class="empty');
  });
});

describe('adoption', () => {
  const adoption = ['relayShares', 'collaborations', 'cloudProjects', 'firstEdits', 'signIns', 'githubConnections'].map((metric) => growthOf(metric));

  it('shows each first with its ever total', () => {
    const body = page(Adoption, { adoption, notTracked: [{ label: 'Pull requests or commits made from Feega', event: 'pr_created' }] });

    expect(body).toContain('Shared a relay link');
    expect(body).toContain('Collaborated in real time');
    expect(body).toContain('Opened a Cloud project');
  });

  it('lists what is not tracked yet, with the event to add', () => {
    const body = page(Adoption, { adoption, notTracked: [{ label: 'Pull requests or commits made from Feega', event: 'pr_created' }] });

    expect(body).toContain('Not tracked yet');
    expect(body).toContain('Pull requests or commits made from Feega');
    expect(body).toContain('pr_created');
  });
});

describe('geography, realtime and retention', () => {
  it('draws a bar per country with its share', () => {
    const body = page(Geography, { insights: INSIGHTS });

    expect(body).toMatch(/Italy[\s\S]*?>8</);
    expect(body).toContain('67%');
    expect(body).toContain('Unknown');
  });

  it('shows who is active now with the last 30 minutes', () => {
    const body = page(Realtime, { insights: INSIGHTS });

    expect(body).toMatch(/class="value[^"]*"[^>]*>3<\/span><span class="label[^>]*>Active now/);
    expect(body).toContain('<rect');
  });

  it('draws the daily retention curve and the cohort table', () => {
    const body = page(Retention, { insights: INSIGHTS, retention: null, funnel: null });

    expect(body).toContain('<polyline');
    expect(body).toMatch(/<td[^>]*>2026-11-23<\/td><td[^>]*>5<\/td>[\s\S]*?<td[^>]*>40%<\/td><td[^>]*>20%<\/td><td[^>]*>-<\/td>/);
  });

  it('grades our weekly numbers and cites the benchmark sources', () => {
    const body = page(Retention, { insights: INSIGHTS, retention: null, funnel: null });

    expect(body).toContain('Our numbers vs Feega targets');
    expect(body).toContain('<span class="grade good">good</span>');
    expect(body).toContain('href="https://amplitude.com/benchmarks/product-performance"');
    expect(body).toContain('our own estimate');
  });

  it('says so when the charts could not load', () => {
    expect(page(Geography, { insights: null })).toContain("Couldn't load these charts.");
  });
});

const ACTIVATED = {
  weeks: [1, 2, 3, 4, 8, 12],
  internal: true,
  cohorts: [{ week: '2026-11-02', installs: 8, cells: [1, 2, 3, 4, 8, 12].map((week, index) => ({ week, rate: [50, 38, 25, 25, 13, null][index] })) }]
};

const withActivated = (activated: object | null) => ({ ...INSIGHTS, retention: null, activated });

describe('activated retention', () => {
  it('sits above the raw curve and is labelled the headline metric', () => {
    const body = page(Retention, { insights: withActivated(ACTIVATED), retention: null, funnel: null });

    expect(body).toContain('Headline metric');
    expect(body.indexOf('Activated retention')).toBeGreaterThan(-1);
    expect(body.indexOf('Activated retention')).toBeLessThan(body.indexOf('All installs, any activity'));
    expect(body.indexOf('All installs, any activity')).toBeLessThan(body.indexOf('<polyline'));
  });

  it('states what it measures', () => {
    const body = page(Retention, { insights: withActivated(ACTIVATED), retention: null, funnel: null });

    expect(body).toContain('Devices whose first edit starts the cohort, active again with an edit in week N. CI, internal devices and bots excluded.');
  });

  it('shows W1 to W12 averages, W1 and W4 graded against the benchmarks', () => {
    const body = page(Retention, { insights: withActivated(ACTIVATED), retention: null, funnel: null });

    expect(body).toMatch(/data-testid="activated-weeks"[\s\S]*?W1[\s\S]*?50%[\s\S]*?W8[\s\S]*?13%/);
    expect(body).toContain('<span class="grade great">great</span>');
    expect(body).toMatch(/<th[^>]*>\+8 weeks<\/th><th[^>]*>\+12 weeks<\/th>/);
  });

  it('explains an empty cohort list by the late arrival of device ids', () => {
    const body = page(Retention, { insights: withActivated({ ...ACTIVATED, cohorts: [{ week: '2026-11-30', installs: 0, cells: [] }] }), retention: null, funnel: null });

    expect(body).toContain('No device has made a first edit with a device id yet. Device ids reach events from 5 December 2026, so this fills up as people update.');
  });

  it('does not explain it when devices are counted', () => {
    expect(page(Retention, { insights: withActivated(ACTIVATED), retention: null, funnel: null })).not.toContain('No device has made a first edit');
  });

  it('says it is not available yet when the database cannot count it', () => {
    const body = page(Retention, { insights: withActivated(null), retention: null, funnel: null });

    expect(body).toContain('Activated retention needs the database update that is not applied yet.');
    expect(body).toContain('All installs, any activity');
  });

  it('says internal devices are not left out yet when the fallback answered', () => {
    const body = page(Retention, { insights: withActivated({ ...ACTIVATED, internal: false }), retention: null, funnel: null });

    expect(body).toContain('Internal devices are not left out yet: the database update is not applied.');
  });
});

describe('internal devices page', () => {
  const DEVICES = [{ deviceId: 'ab'.repeat(16), label: 'Andrea laptop', addedAt: '2026-12-05T10:00:00Z', events: 1234 }];

  it('lists each device with its label and the events it stands for', () => {
    const body = page(Devices, { devices: DEVICES });

    expect(body).toContain('Andrea laptop');
    expect(body).toContain('ab'.repeat(16));
    expect(body).toContain('1,234');
  });

  it('has a form to add a device and one to remove it', () => {
    const body = page(Devices, { devices: DEVICES });

    expect(body).toMatch(/<form[^>]*action="\?\/add"/);
    expect(body).toMatch(/<form[^>]*action="\?\/remove"/);
  });

  it('tells how to find the device id', () => {
    expect(page(Devices, { devices: [] })).toContain('npx feega device-id');
  });

  it('says it is not available yet without the database update', () => {
    expect(page(Devices, { devices: null })).toContain('The internal devices list needs the database update that is not applied yet.');
  });
});

describe('usage', () => {
  it('says so for each block that could not load', () => {
    const body = page(Usage, { bySurface: null, weekly: null, surfaces: null, onboarding: null, diffs: null, editDims: null, features: null, agents: null, errors: null, frameworks: null });

    expect(body).toContain("Couldn't load this table.");
  });
});

describe('billing', () => {
  it('shows MRR, ARPU and the active subscriptions as tiles in the billing currency', () => {
    const body = page(Billing, { billing: BILLING });

    expect(body).toMatch(/class="value[^"]*"[^>]*>€120<\/span><span class="label[^>]*>MRR/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>€24<\/span><span class="label[^>]*>ARPU/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>5<\/span><span class="label[^>]*>Active subscriptions/);
  });

  it('draws revenue with its cumulative line, subscriptions by plan, trials, failed payments and refunds', () => {
    const body = page(Billing, { billing: BILLING });

    expect(body).toContain('<polyline');
    expect(body).toMatch(/<td[^>]*>Pro<\/td><td[^>]*>5<\/td><td[^>]*>€120<\/td>/);
    expect(body).toContain('50%');
    expect(body).toContain('Failed payments');
    expect(body).toContain('Refunds');
  });

  it('shows a muted empty state when Stripe could not be read', () => {
    expect(page(Billing, { billing: null })).toContain("Couldn't read Stripe.");
  });
});

describe('projects', () => {
  const count = (value: string, installs: number) => ({ value, installs });
  const data = {
    projects: {
      empty: false,
      distinct: { installs: 12, devices: 9 },
      frameworks: [count('next', 5)],
      frameworkVersions: [count('next 15', 4)],
      packageManagers: [count('pnpm', 6)],
      visibility: [count('public', 3), count('private', 7)],
      hosts: [count('github', 9)],
      sizes: [count('<200', 4)],
      monorepo: [count('no', 8)],
      typescript: [count('yes', 8)],
      projectsPerInstall: [count('1', 6), count('2', 2)],
      publicRepos: [{ name: 'ada/site', first: '2026-12-01', last: '2026-12-04', installs: 2 }],
      devices: { os: [count('darwin', 7)], editors: [count('vscode', 5)], browsers: [count('chrome', 3)], formFactors: [count('mobile', 1)], viewports: [count('<640', 1)], nodeMajors: [count('22', 6)], cpus: [count('5-8', 4)], rams: [count('<=16', 4)], hostVersions: [count('1.92.0', 5)] }
    }
  };

  it('shows frameworks, package managers, visibility, hosts, sizes and public repos', () => {
    const body = page(Projects, data);

    for (const text of ['next 15', 'pnpm', 'public', 'private', 'github', '&lt;200', 'ada/site', '2026-12-04']) {
      expect(body).toContain(text);
    }
  });

  it('shows the devices: os, editors, browsers, form factor and buckets', () => {
    const body = page(Projects, data);

    for (const text of ['darwin', 'vscode', 'chrome', 'mobile', '5-8', '1.92.0']) {
      expect(body).toContain(text);
    }
    expect(body).toMatch(/>9<\/span><span class="label[^>]*>Devices/);
  });

  it('says there is no data yet instead of drawing empty tables', () => {
    const body = page(Projects, { projects: { ...data.projects, empty: true, frameworks: [], publicRepos: [], visibility: [] } });

    expect(body).toContain('No project data yet');
  });

  it('says so when the read failed', () => {
    expect(page(Projects, { projects: null })).toContain("Couldn't load this table.");
  });
});

describe('traffic', () => {
  const point = (day: string, value: number, growth: number | null, partial = false) => ({ day, value, total: value, growth, partial });
  const chip = (id: string, label: string, selected: boolean) => ({ id, label, selected, href: `/app/admin/stats/traffic?sites=${id}` });
  const rows = [{ name: '/pricing', visitors: 10, pageviews: 12 }];
  const data = {
    traffic: {
      status: 'ok',
      metric: 'visitors',
      metrics: [
        { id: 'visitors', label: 'Visitors', active: true, href: '/app/admin/stats/traffic' },
        { id: 'pageviews', label: 'Pageviews', active: false, href: '/app/admin/stats/traffic?metric=pageviews' }
      ],
      sites: [chip('landing', 'Landing', true), chip('app', 'App', true), chip('docs', 'Docs', false), chip('blog', 'Blog', false)],
      notices: [],
      series: { points: [point('2026-11-16', 200, 100), point('2026-11-23', 400, 100), point('2026-11-30', 300, null, true)], last: 400, change: 100, average: 300, avgGrowth: 41.4 },
      pages: rows,
      referrers: [{ name: 'Direct', visitors: 30, pageviews: 40 }],
      countries: [{ country: 'IT', installs: 30, share: 100 }],
      devices: [{ name: 'desktop', visitors: 35, pageviews: 60 }]
    }
  };

  it('offers each site as a toggle chip, the selected ones pressed', () => {
    const body = page(Traffic, data);

    for (const label of ['Landing', 'App', 'Docs', 'Blog']) {
      expect(body).toContain(`>${label}</a>`);
    }
    expect(body).toMatch(/aria-current="true"[^>]*>Landing/);
    expect(body).toMatch(/aria-current="true"[^>]*>App/);
    expect(body).not.toMatch(/aria-current="true"[^>]*>Docs/);
    expect(body).toContain('href="/app/admin/stats/traffic?sites=docs"');
  });

  it('shows the average weekly growth, the average per week and the last full week', () => {
    const body = page(Traffic, data);

    expect(body).toMatch(/class="value[^"]*"[^>]*>\+41\.4%<\/span><span class="label[^>]*>Avg weekly growth/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>300<\/span><span class="label[^>]*>Avg visitors per week/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>400<\/span><span class="label[^>]*>Visitors, last full week/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>\+100%<\/span><span class="label[^>]*>Week over week/);
  });

  it('draws bars with the cumulative line, the partial week greyed out', () => {
    const body = page(Traffic, data);

    expect(body).toContain('<polyline');
    expect(body.match(/<rect/g)).toHaveLength(3);
    expect(body.match(/class="bar partial"/g)).toHaveLength(1);
  });

  it('writes the growth of each week above its bar and in a row under the chart', () => {
    const body = page(Traffic, data);

    expect(body).toMatch(/<text[^>]*class="bar-note[^"]*"[^>]*>\+100%<\/text>/);
    expect(body).toMatch(/<td[^>]*>11-23<\/td>[\s\S]*?<td[^>]*>\+100%<\/td>/);
    expect(body).toContain('partial');
  });

  it('toggles between visitors and pageviews', () => {
    const body = page(Traffic, data);

    expect(body).toMatch(/aria-current="true"[^>]*>Visitors/);
    expect(body).toContain('href="/app/admin/stats/traffic?metric=pageviews"');
  });

  it('names the metric in the labels when pageviews are shown', () => {
    const views = { traffic: { ...data.traffic, metric: 'pageviews' } };

    expect(page(Traffic, views)).toContain('Avg pageviews per week');
  });

  it('lists pages, referrers, countries and devices', () => {
    const body = page(Traffic, data);

    for (const text of ['/pricing', 'Direct', 'Italy', 'desktop']) {
      expect(body).toContain(text);
    }
  });

  it('mutes a selected site without analytics and one that failed to load', () => {
    const notices = [{ label: 'Docs', state: 'disabled' }, { label: 'Blog', state: 'failed' }];
    const body = page(Traffic, { traffic: { ...data.traffic, notices } });

    expect(body).toMatch(/Docs[\s\S]*?Analytics not enabled for this project/);
    expect(body).toMatch(/Blog[\s\S]*?Couldn't read Vercel Analytics/);
  });

  it('draws nothing when no selected site has data', () => {
    const body = page(Traffic, { traffic: { ...data.traffic, series: null, pages: null, referrers: null, countries: null, devices: null, notices: [{ label: 'Docs', state: 'disabled' }] } });

    expect(body).toContain('Analytics not enabled for this project');
    expect(body).not.toContain('<rect');
    expect(body).not.toContain('Top pages');
  });

  it('names the missing variable when there is no token', () => {
    const body = page(Traffic, { traffic: { status: 'no-token', envVar: 'VERCEL_ANALYTICS_TOKEN' } });

    expect(body).toContain('VERCEL_ANALYTICS_TOKEN');
    expect(body).not.toContain('<rect');
  });

  it('says so when the read broke', () => {
    expect(page(Traffic, { traffic: null })).toContain("Couldn't read Vercel Analytics.");
  });

  it('writes no semicolons in the copy', () => {
    const text = page(Traffic, data).replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');

    expect(text).not.toContain(';');
  });
});


describe('collaboration', () => {
  const series = (inRange: number) => ({ ever: inRange, inRange, series: days.map((day, index) => ({ day, count: index, total: index })) });
  const collab = {
    series: Object.fromEntries(Object.values(CollabMetric).map((metric) => [metric, series(4)])),
    figures: { inviteAcceptance: 50, invitesPending: 2, visitsPerSession: 1.5, avgParticipants: 2.3, medianMinutes: 65 },
    notTracked: [{ section: 'visitors', label: 'Guests who opened a shared project without an account', event: 'share_visit' }]
  };

  it('shows the figures as tiles and a cumulative line per chart', () => {
    const body = page(Collaboration, { collab });

    expect(body).toMatch(/class="value[^"]*"[^>]*>50%<\/span><span class="label[^>]*>Acceptance/);
    expect(body).toMatch(/class="value[^"]*"[^>]*>65 min<\/span>/);
    expect(body).toContain('<polyline');
  });

  it('shows what is not tracked yet inside its section', () => {
    const body = page(Collaboration, { collab });

    expect(body).toContain('Not tracked yet: Guests who opened a shared project without an account');
    expect(body).toContain('share_visit');
  });

  it('shows a muted empty state when the data could not be read', () => {
    expect(page(Collaboration, { collab: null })).toContain("Couldn't load the collaboration metrics.");
  });
});

describe('sources', () => {
  const line = { id: 'kiro', label: 'Kiro', installs: 4, active: 6, activated: 2, share: 67, rate: 50 };
  const data = { range: RANGE, sources: { hosts: [line], launchers: [{ ...line, id: 'orca', label: 'Orca' }], clients: [{ id: 'claude_ai', label: 'Claude.ai', sessions: 9, share: 100 }], installs: 8, sessions: 9 }, internal: { scope: 'exclude', ready: true } };

  it('shows every source with its share and activation', () => {
    const html = page(Sources, data);

    expect(html).toContain('Kiro');
    expect(html).toContain('Orca');
    expect(html).toContain('Claude.ai');
    expect(html).toContain('67%');
    expect(html).toContain('50%');
  });

  it('says so when a view has nothing in the range', () => {
    const html = page(Sources, { ...data, sources: { hosts: [], launchers: [], clients: [], installs: 0, sessions: 0 } });

    expect(html).toContain('No editor installs in this range.');
    expect(html).toContain('No MCP sessions in this range.');
  });
});
