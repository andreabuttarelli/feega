import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { spentIn } from './caps';
import { DAY_WINDOW_MS } from './limits';
import { sandboxStore } from './ledger-db';
import { RunState } from './provider';
import { reap } from './reaper';
import { SandboxState } from './states';
import type { Deps } from './service';
import { fakeProvider } from './testing/fake-provider';

const MIGRATIONS = ['20261205120000_cloud_sandboxes.sql', '20261223140000_feega_machine_charges.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const SWITCH_ON = join(process.cwd(), 'docs/runbooks/agent37-switch-on.sql');
const ORG = '82813960-3537-4ec8-8524-b966b46105f1';
const USER = '22222222-2222-4222-8222-222222222222';
const LANDING = 'f4bcaebd-1a35-4227-824e-6736b0fa14c8';
const LEADS = 'd7e6cb03-3a2a-4c21-a06a-b0defb25c792';
const LANDING_ROW = '6474d309-9214-46c5-9994-ee3e251ba26a';
const LEADS_ROW = 'd014c229-ccb7-44a6-8ad6-d8d0842a60f1';
const LEADS_MACHINE = 'fs-7cb8d7bc1923c44e1fbd5772-b';
const NOW = Date.parse('2026-12-23T23:02:00Z');
const HOUR = 3_600_000;
const DAILY_CAP_MICROS = 50_000;

const STUBS = `
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create table public.orgs (id uuid primary key);
  create table public.team_projects (id uuid primary key, org_id uuid, repo text);
  create table public.share_sessions (id text primary key);
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select id from public.orgs $$;
  insert into public.orgs values ('${ORG}');
  insert into auth.users values ('${USER}');
  insert into public.team_projects values ('${LANDING}', '${ORG}', 'acme/landing'), ('${LEADS}', '${ORG}', 'acme/leads');
`;

const OWNER_ROWS = `
  insert into public.cloud_sandboxes (id, org_id, project_id, provider, provider_name, region, repo, state, host_version, created_by, created_at, started_at, stopped_at, last_activity_at, deadline_at) values
    ('${LANDING_ROW}', '${ORG}', '${LANDING}', 'agent37', 'fs-7926c6604eb9c54a82cee0c9', 'eu', 'acme/landing', 'stopped', 'feega@0.6.6', '${USER}', '2026-12-23 17:37:43+00', '2026-12-23 17:37:43.833+00', '2026-12-23 17:50:10.535+00', '2026-12-23 16:41:08.174+00', null),
    ('${LEADS_ROW}', '${ORG}', '${LEADS}', 'agent37', '${LEADS_MACHINE}', 'eu', 'acme/leads', 'running', 'feega@0.9.1', '${USER}', '2026-12-06 10:00:00+00', '2026-12-23 23:01:07.092+00', null, '2026-12-23 22:53:52.805+00', '2026-12-23 23:30:00+00');
  insert into public.cloud_sandbox_sessions (provider_session_id, sandbox_id, org_id, project_id, started_at, stopped_at) values
    ('v8h87mgb68', '${LANDING_ROW}', '${ORG}', '${LANDING}', '2026-12-23 17:37:43.833+00', null),
    ('3yhsjvwzp1', '${LEADS_ROW}', '${ORG}', '${LEADS}', '2026-12-23 22:24:52.508+00', null),
    ('vl7pm1y4yo', '${LEADS_ROW}', '${ORG}', '${LEADS}', '2026-12-23 23:01:07.092+00', null);
`;

type Row = Record<string, unknown>;

const jsonable = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]));

async function pgliteWithOwnerRows(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
  await db.exec(readFileSync(SWITCH_ON, 'utf8'));
  await db.exec(OWNER_ROWS);

  return db;
}

const tableOf = async (db: PGlite, name: string): Promise<Row[]> => (await db.query<Row>(`select * from public.${name}`)).rows.map(jsonable);

describe('the owner rows of 2026-12-23, in a database with the real migrations', () => {
  it('stops counting the two machines that no longer exist, so the cap is not hit', async () => {
    const db = await pgliteWithOwnerRows();
    const fake = fakeDb({ cloud_sandboxes: await tableOf(db, 'cloud_sandboxes'), cloud_sandbox_sessions: await tableOf(db, 'cloud_sandbox_sessions'), team_projects: await tableOf(db, 'team_projects') }, { unique: { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] } });
    const store = sandboxStore(fake);
    const provider = fakeProvider(NOW);
    await provider.create({ name: LEADS_MACHINE, tags: { app: 'feega-sandbox' }, timeoutMs: HOUR, networkPolicy: 'deny-all' });
    const view = provider.view;
    provider.view = async (name) => ({ ...(await view(name)), sessionId: name === LEADS_MACHINE ? 'vl7pm1y4yo' : null });
    const deps = { provider, store, env: {}, nowMs: () => NOW, host: { spec: 'feega@0.9.1' }, projectEnv: async () => ({}), region: 'eu', shares: { touch: async () => undefined, close: async () => undefined } } as unknown as Deps;
    const before = spentIn(await store.sessionsSince(ORG, 0), DAY_WINDOW_MS, NOW);

    await reap(deps);

    const sessions = await store.sessionsSince(ORG, 0);
    const after = spentIn(sessions, DAY_WINDOW_MS, NOW);
    const byId = (id: string) => sessions.find((one) => one.providerSessionId === id)!;
    expect(before).toBeGreaterThan(DAILY_CAP_MICROS);
    expect(after).toBeLessThan(DAILY_CAP_MICROS);
    expect(byId('v8h87mgb68')).toMatchObject({ stoppedAtMs: Date.parse('2026-12-23T17:50:10.535Z') });
    expect(byId('3yhsjvwzp1').stoppedAtMs).toBeLessThanOrEqual(Date.parse('2026-12-23T23:01:07.092Z'));
    expect(byId('vl7pm1y4yo').stoppedAtMs).toBeNull();
    expect((await store.byProject(LEADS))?.state).toBe(SandboxState.Running);
    expect(await provider.view(LEADS_MACHINE)).toMatchObject({ state: RunState.Running });

    for (const closed of ['v8h87mgb68', '3yhsjvwzp1']) {
      const one = byId(closed);
      await db.query('update public.cloud_sandbox_sessions set stopped_at = $2, stop_reason = $3, duration_ms = $4, cost_micros = $5, cost_is_worst_case = $6 where provider_session_id = $1', [closed, new Date(one.stoppedAtMs as number), one.stopReason, one.durationMs, one.costMicros, one.costIsWorstCase]);
    }
    const open = await db.query<Row>('select provider_session_id from public.cloud_sandbox_sessions where stopped_at is null');
    expect(open.rows.map((row) => row.provider_session_id)).toEqual(['vl7pm1y4yo']);
  });
});
