import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InternalScope } from '$lib/admin/internal-scope';
import { activatedArgs, rawArgs } from '$lib/admin/retention-activated';
import { DEFAULT_FILTERS, rpcArgs, type RetentionFilters } from '$lib/admin/retention-filters';
import { InsightPart, loadInsights, type ActivityRow, type CohortRaw, type InsightsSource } from './stats-insights';
import { pagedInsights } from './stats-insights-paged';
import { GrowthMetric } from './stats-growth';
import { sqlGrowth, sqlInsights, type Rpc } from './stats-sql';

const URL = process.env.RETENTION_PG_URL;

type Db = { connect: () => Promise<void>; end: () => Promise<void>; query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
const { Client } = createRequire(import.meta.url)('pg') as { Client: new (config: { connectionString?: string }) => Db };
const NOW = new Date('2026-12-05T10:00:00Z');
const RANGE = { preset: '30d', from: '2026-11-06', to: '2026-12-05' } as const;
const TODAY = '2026-12-05';
const VERSION = '0.5.9';
const TABLE_FUNCTIONS = ['admin_countries', 'admin_countries_v2', 'admin_growth_first_days', 'admin_growth_first_days_v2'];

const ids = { a: '00000000-0000-0000-0000-00000000000a', b: '00000000-0000-0000-0000-00000000000b', c: '00000000-0000-0000-0000-00000000000c', d: '00000000-0000-0000-0000-00000000000d' };

type Fixture = { install: string; day: string; event?: string; signed_in?: boolean | null; ci?: boolean | null; device_id?: string | null; country?: string; error_class?: string; os?: string; tty?: boolean | null; editor?: string };

const FIXTURE: Fixture[] = [
  { install: ids.a, day: '2026-11-10', device_id: 'dev-a' },
  { install: ids.a, day: '2026-11-11', event: 'opened' },
  { install: ids.a, day: '2026-11-17', event: 'edit' },
  { install: ids.b, day: '2026-11-10' },
  { install: ids.c, day: '2026-11-12', signed_in: true, device_id: 'dev-c' },
  { install: ids.c, day: '2026-11-13', event: 'project_detected', signed_in: true },
  { install: ids.c, day: '2026-11-14', event: 'edit', signed_in: true },
  { install: ids.c, day: '2026-11-20', event: 'opened', signed_in: true }
];

const CI_RUN: Fixture[] = [
  { install: ids.d, day: '2026-11-10', ci: true },
  { install: ids.d, day: '2026-11-11', ci: true }
];

const activity = (): ActivityRow[] => FIXTURE.map((row) => ({ install_id: row.install, created_at: `${row.day}T12:00:00+00:00`, country: 'IT' }));

const run = describe.skipIf(!URL);

run('retention sql against a real postgres', () => {
  const db = new Client({ connectionString: URL });

  const rpc: Rpc = async <T>(fn: string, args: Record<string, unknown> = {}) => {
    const names = Object.keys(args);
    const call = `public.${fn}(${names.map((name, index) => `${name} => $${index + 1}`).join(', ')})`;

    if (TABLE_FUNCTIONS.includes(fn)) {
      return (await db.query(`select * from ${call}`, Object.values(args))).rows as T;
    }

    const { rows } = await db.query(`select ${call} as out`, Object.values(args));

    return rows[0].out as T;
  };

  const cohorts = async (filters: RetentionFilters, scope = InternalScope.Include) => (await sqlInsights(rpc).cohorts(RANGE, TODAY, filters, scope)).raw;

  const insert = async (rows: Fixture[]) => {
    for (const row of rows) {
      await db.query('insert into public.usage_events (created_at, install_id, device_id, event, ext_version, signed_in, ci, country, error_class, os, tty, editor) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)', [
        `${row.day}T12:00:00Z`,
        row.install,
        row.device_id ?? null,
        row.event ?? 'session_start',
        VERSION,
        row.signed_in ?? null,
        row.ci ?? null,
        row.country ?? null,
        row.error_class ?? null,
        row.os ?? 'darwin',
        row.tty ?? null,
        row.editor ?? 'vscode'
      ]);
    }
  };

  beforeAll(async () => {
    await db.connect();
    await db.query('truncate public.usage_events, public.admin_internal_devices');
    await insert(FIXTURE);
  });

  afterAll(() => db.end());

  const insightsOf = (source: InsightsSource) => loadInsights(source, RANGE, NOW, [InsightPart.Retention]);
  const reset = (rows: Fixture[]) => db.query('truncate public.usage_events').then(() => insert(rows));
  const normal = (raw: CohortRaw) => JSON.stringify({ firsts: [...raw.firsts].sort((x, y) => x.day.localeCompare(y.day)), retained: [...raw.retained].sort((x, y) => x.offset - y.offset), weekActive: [...raw.weekActive].sort((x, y) => x.week.localeCompare(y.week) || x.offset - y.offset) });

  it('the default filters give exactly the numbers of the legacy function', async () => {
    const legacy = await rpc<CohortRaw>('admin_retention', { p_from: RANGE.from, p_to: RANGE.to, p_today: TODAY });

    expect(normal(await cohorts(DEFAULT_FILTERS))).toBe(normal(legacy));
  });

  it('the default filters give the numbers of the paged path', async () => {
    const paged = await insightsOf(pagedInsights(async () => activity()));
    const sql = await insightsOf(sqlInsights(rpc));

    expect(sql?.dailyRetention).toEqual(paged?.dailyRetention);
    expect(sql?.weeklyCohorts).toEqual(paged?.weeklyCohorts);
  });

  it('keeps CI installs out by default and counts them when asked', async () => {
    await insert(CI_RUN);
    const firstDay = async (filters: RetentionFilters) => (await cohorts(filters)).firsts.find((first) => first.day === '2026-11-10')?.installs;

    expect(await firstDay(DEFAULT_FILTERS)).toBe(2);
    expect(await firstDay({ ...DEFAULT_FILTERS, ci: 'include' })).toBe(3);

    await db.query('delete from public.usage_events where ci = true');
  });

  it('counts only signed in installs', async () => {
    const raw = await cohorts({ ...DEFAULT_FILTERS, population: 'signed_in' });

    expect(raw.firsts).toEqual([{ day: '2026-11-12', installs: 1 }]);
  });

  it('counts only anonymous installs', async () => {
    const raw = await cohorts({ ...DEFAULT_FILTERS, population: 'anonymous' });

    expect(raw.firsts).toEqual([{ day: '2026-11-10', installs: 2 }]);
  });

  it('starts the cohort on the first project detected', async () => {
    const raw = await cohorts({ ...DEFAULT_FILTERS, entry: 'project' });

    expect(raw.firsts).toEqual([{ day: '2026-11-13', installs: 1 }]);
    expect(raw.retained).toEqual([{ offset: 1, installs: 1 }, { offset: 7, installs: 1 }]);
  });

  it('starts the cohort on the first edit', async () => {
    const raw = await cohorts({ ...DEFAULT_FILTERS, entry: 'edit' });

    expect(raw.firsts).toEqual([{ day: '2026-11-14', installs: 1 }, { day: '2026-11-17', installs: 1 }]);
  });

  it('counts a return only when the editor was opened', async () => {
    const raw = await cohorts({ ...DEFAULT_FILTERS, return: 'opened' });

    expect(raw.retained).toEqual([{ offset: 1, installs: 1 }, { offset: 8, installs: 1 }]);
  });

  it('counts a return only when an edit was made', async () => {
    const raw = await cohorts({ ...DEFAULT_FILTERS, return: 'edit' });

    expect(raw.retained).toEqual([{ offset: 2, installs: 1 }, { offset: 7, installs: 1 }]);
  });

  it('counts devices, leaving out events without one', async () => {
    const raw = await cohorts({ ...DEFAULT_FILTERS, unit: 'devices' });

    expect(raw.firsts).toEqual([{ day: '2026-11-10', installs: 1 }, { day: '2026-11-12', installs: 1 }]);
  });

  it('answers empty for a value outside the whitelist', async () => {
    const raw = await rpc<CohortRaw>('admin_retention_v2', { p_from: RANGE.from, p_to: RANGE.to, p_today: TODAY, ...rpcArgs(DEFAULT_FILTERS), p_unit: 'users' });

    expect(raw).toEqual({ firsts: [], retained: [], weekActive: [] });
  });

  it('refuses the public roles', async () => {
    const { rows } = await db.query("select has_function_privilege('anon', 'public.admin_retention_v2(date,date,date,text,text,text,text,boolean)', 'execute') as anon, has_function_privilege('service_role', 'public.admin_retention_v2(date,date,date,text,text,text,text,boolean)', 'execute') as service");

    expect(rows[0]).toEqual({ anon: false, service: true });
  });

  describe('internal devices', () => {
    const INTERNAL = 'f'.repeat(32);
    const uuid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
    const [g, h, e, i1, i2, i3, i4, i5, i6] = [10, 11, 12, 21, 22, 23, 24, 25, 26].map(uuid);
    const DEVICE_G = '1'.repeat(32);
    const DEVICE_H = '2'.repeat(32);

    const ACTIVATED: Fixture[] = [
      { install: g, day: '2026-11-10', event: 'first_edit', device_id: DEVICE_G },
      { install: g, day: '2026-11-18', event: 'edit', device_id: DEVICE_G },
      { install: g, day: '2026-12-02', event: 'edit', device_id: DEVICE_G },
      { install: h, day: '2026-11-11', event: 'first_edit', device_id: DEVICE_H },
      { install: h, day: '2026-11-12', device_id: DEVICE_H },
      { install: e, day: '2026-11-10', event: 'first_edit', device_id: INTERNAL },
      { install: e, day: '2026-11-18', event: 'edit', device_id: INTERNAL }
    ];

    const COUNTRIES: Fixture[] = [
      { install: i1, day: '2026-11-10', country: 'IT' },
      { install: i1, day: '2026-11-10', event: 'project_detected', country: 'IT' },
      { install: i1, day: '2026-11-10', event: 'editor_opened', country: 'IT' },
      { install: i1, day: '2026-11-10', event: 'element_selected', country: 'IT' },
      { install: i1, day: '2026-11-10', event: 'first_edit', country: 'IT' },
      { install: i2, day: '2026-11-11', country: 'IT' },
      { install: i2, day: '2026-11-11', event: 'project_detected', country: 'IT' },
      { install: i2, day: '2026-11-11', event: 'editor_opened', country: 'IT' },
      { install: i3, day: '2026-11-12', country: 'IT' },
      { install: i3, day: '2026-11-12', event: 'no_project', error_class: 'no_package', country: 'IT' },
      { install: i4, day: '2026-11-12', country: 'IT' },
      { install: i4, day: '2026-11-12', event: 'framework_unsupported', error_class: 'vue2', country: 'IT' },
      { install: i5, day: '2026-11-12', ci: true, country: 'IT' },
      { install: i6, day: '2026-11-10', device_id: INTERNAL, country: 'US' },
      { install: i6, day: '2026-11-10', event: 'project_detected', country: 'US' },
      { install: i6, day: '2026-11-10', event: 'first_edit', country: 'US' }
    ];

    const week = (rows: { week: string; offset: number; installs: number }[]) => rows.map((row) => [row.week, row.offset, row.installs]);
    const v3 = (args: Record<string, unknown>, from: string = RANGE.from) => rpc<CohortRaw>('admin_retention_v3', { p_from: from, p_to: RANGE.to, p_today: TODAY, ...args });

    beforeAll(async () => {
      await db.query('insert into public.admin_internal_devices (device_id, label) values ($1, $2)', [INTERNAL, 'Andrea laptop']);
    });

    afterAll(() => db.query('truncate public.admin_internal_devices'));

    it('counts a weekly cohort of devices that edited and edited again, weeks 1 to 12', async () => {
      await reset(ACTIVATED);

      const raw = await v3(activatedArgs(InternalScope.Exclude));

      expect(raw.firsts).toEqual([{ day: '2026-11-10', installs: 1 }, { day: '2026-11-11', installs: 1 }]);
      expect(week(raw.weekActive)).toEqual([['2026-11-09', 1, 1], ['2026-11-09', 3, 1]]);
      expect(raw.retained).toEqual([]);
    });

    it('counts the internal device when asked', async () => {
      const raw = await v3(activatedArgs(InternalScope.Include));

      expect(raw.firsts).toEqual([{ day: '2026-11-10', installs: 2 }, { day: '2026-11-11', installs: 1 }]);
      expect(week(raw.weekActive)).toEqual([['2026-11-09', 1, 2], ['2026-11-09', 3, 1]]);
    });

    it('measures weeks 8 and 12 for a cohort old enough', async () => {
      await reset([
        { install: g, day: '2026-09-08', event: 'first_edit', device_id: DEVICE_G },
        { install: g, day: '2026-11-03', event: 'edit', device_id: DEVICE_G },
        { install: g, day: '2026-12-01', event: 'edit', device_id: DEVICE_G }
      ]);

      const raw = await v3(activatedArgs(InternalScope.Exclude), '2026-09-01');

      expect(week(raw.weekActive)).toEqual([['2026-09-07', 8, 1], ['2026-09-07', 12, 1]]);
    });

    it('does not mistake an old first edit for a new one', async () => {
      await reset([
        { install: g, day: '2026-06-01', event: 'first_edit', device_id: DEVICE_G },
        { install: g, day: '2026-11-18', event: 'edit', device_id: DEVICE_G }
      ]);

      expect((await v3(activatedArgs(InternalScope.Exclude))).firsts).toEqual([]);
    });

    it('drops a whole install seen once on an internal device', async () => {
      await reset([
        { install: e, day: '2026-11-10', device_id: INTERNAL },
        { install: e, day: '2026-11-11' },
        { install: g, day: '2026-11-10' }
      ]);

      expect((await v3(rawArgs(DEFAULT_FILTERS, InternalScope.Exclude))).firsts).toEqual([{ day: '2026-11-10', installs: 1 }]);
      expect((await v3(rawArgs(DEFAULT_FILTERS, InternalScope.Include))).firsts).toEqual([{ day: '2026-11-10', installs: 2 }]);
    });

    it('answers the numbers of v2 with internal devices included', async () => {
      await reset(FIXTURE);

      const second = await rpc<CohortRaw>('admin_retention_v2', { p_from: RANGE.from, p_to: RANGE.to, p_today: TODAY, ...rpcArgs(DEFAULT_FILTERS) });

      expect(normal(await v3(rawArgs(DEFAULT_FILTERS, InternalScope.Include)))).toBe(normal(second));
    });

    it('answers empty for a granularity outside the whitelist', async () => {
      const raw = await v3({ ...rawArgs(DEFAULT_FILTERS, InternalScope.Exclude), p_granularity: 'month' });

      expect(raw).toEqual({ firsts: [], retained: [], weekActive: [] });
    });

    it('leaves internal installs out of the countries', async () => {
      await reset(COUNTRIES);

      const excluded = await sqlInsights(rpc).countries(RANGE, InternalScope.Exclude);
      const included = await sqlInsights(rpc).countries(RANGE, InternalScope.Include);

      expect(excluded.map((row) => [row.country, Number(row.installs)])).toEqual([['IT', 5]]);
      expect(included.map((row) => [row.country, Number(row.installs)]).sort()).toEqual([['IT', 5], ['US', 1]]);
    });

    it('leaves internal installs out of the growth first days', async () => {
      const total = (rows: { count: number }[]) => rows.reduce((sum, row) => sum + Number(row.count), 0);

      expect(total(await sqlGrowth(rpc).firstDays(GrowthMetric.Installs, InternalScope.Exclude))).toBe(5);
      expect(total(await sqlGrowth(rpc).firstDays(GrowthMetric.Installs, InternalScope.Include))).toBe(6);
    });

    it('counts the events each internal device stands for, next to its label', async () => {
      const { rows } = await db.query('select device_id, label, events from public.admin_internal_devices_overview()');

      expect(rows).toEqual([{ device_id: INTERNAL, label: 'Andrea laptop', events: '1' }]);
    });

    it('lets only the service role reach the list and the new functions', async () => {
      const { rows } = await db.query(`select
        has_table_privilege('anon', 'public.admin_internal_devices', 'select') as anon_table,
        has_table_privilege('authenticated', 'public.admin_internal_devices', 'select') as auth_table,
        has_table_privilege('service_role', 'public.admin_internal_devices', 'select, insert, delete') as service_table,
        has_function_privilege('anon', 'public.admin_retention_v3(date,date,date,text,text,text,text,boolean,boolean,text)', 'execute') as anon_v3,
        has_function_privilege('authenticated', 'public.admin_excluded_installs(boolean)', 'execute') as auth_excluded,
        has_function_privilege('service_role', 'public.admin_retention_v3(date,date,date,text,text,text,text,boolean,boolean,text)', 'execute') as service_v3`);

      expect(rows[0]).toEqual({ anon_table: false, auth_table: false, service_table: true, anon_v3: false, auth_excluded: false, service_v3: true });
    });

    it('drops npm scanner bots: all linux, no tty, npx, never a project', async () => {
      const bot = { os: 'linux', tty: false, editor: 'npx' };
      const [b1, b2, b3] = [31, 32, 33].map(uuid);
      await reset([
        { install: b1, day: '2026-11-10', ...bot },
        { install: b1, day: '2026-11-11', event: 'session_end', ...bot },
        { install: b2, day: '2026-11-10', ...bot },
        { install: b2, day: '2026-11-10', event: 'project_detected', ...bot },
        { install: b3, day: '2026-11-10', ...bot },
        { install: b3, day: '2026-11-11', os: 'darwin' },
        { install: g, day: '2026-11-10' }
      ]);

      expect((await v3(rawArgs(DEFAULT_FILTERS, InternalScope.Exclude))).firsts).toEqual([{ day: '2026-11-10', installs: 3 }]);
      expect((await v3(rawArgs(DEFAULT_FILTERS, InternalScope.Include))).firsts).toEqual([{ day: '2026-11-10', installs: 4 }]);
    });

    it('drops npm scanner bots whose events carry no tty value at all', async () => {
      const bot = { os: 'linux', tty: null, editor: 'npx' };
      const [b1] = [34].map(uuid);
      await reset([
        { install: b1, day: '2026-11-10', ...bot },
        { install: b1, day: '2026-11-10', event: 'framework_unsupported', ...bot },
        { install: g, day: '2026-11-10' }
      ]);

      expect((await v3(rawArgs(DEFAULT_FILTERS, InternalScope.Exclude))).firsts).toEqual([{ day: '2026-11-10', installs: 1 }]);
    });

    it('refuses a device id that is not 32 hex characters', async () => {
      await expect(db.query("insert into public.admin_internal_devices (device_id, label) values ('abc', 'x')")).rejects.toThrow();
    });
  });
});
