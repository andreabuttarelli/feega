import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { sandboxStore } from './ledger-db';
import { SandboxState } from './states';
import { pgliteDb } from './testing/pglite-db';

const MIGRATION = join(process.cwd(), 'supabase/migrations/20261205120000_cloud_sandboxes.sql');
const ORG = '82813960-3537-4ec8-8524-b966b46105f1';
const USER = '22222222-2222-4222-8222-222222222222';
const PROJECT = 'f4bcaebd-1a35-4227-824e-6736b0fa14c8';
const ROW = '6474d309-9214-46c5-9994-ee3e251ba26a';
const DEADLINE_MS = Date.parse('2026-12-24T07:05:00.000Z');
const LATER_MS = DEADLINE_MS + 5 * 60_000;
const NOW_MS = DEADLINE_MS - 60_000;

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create table public.orgs (id uuid primary key);
  create table public.team_projects (id uuid primary key, org_id uuid, repo text);
  create table public.share_sessions (id text primary key);
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select id from public.orgs $$;
  insert into public.orgs values ('${ORG}');
  insert into auth.users values ('${USER}');
  insert into public.team_projects values ('${PROJECT}', '${ORG}', 'acme/landing');
`;

const RUNNING_ROW = `
  insert into public.cloud_sandboxes (id, org_id, project_id, provider, provider_name, region, repo, state, host_version, created_by, started_at, last_activity_at, deadline_at)
  values ('${ROW}', '${ORG}', '${PROJECT}', 'vercel', 'fs-test', 'eu', 'acme/landing', 'running', 'feega@0.9.1', '${USER}', '2026-12-24 07:00:00+00', '2026-12-24 07:00:00+00', '2026-12-24 07:05:00+00');
`;

async function runningRow() {
  const db = new PGlite();
  await db.exec(STUBS);
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  await db.exec(RUNNING_ROW);

  return sandboxStore(pgliteDb(db));
}

const STOP = { from: [SandboxState.Running], to: SandboxState.Stopping, unchanged: { deadlineAtMs: DEADLINE_MS } };

const park = (store: Awaited<ReturnType<typeof runningRow>>) => store.move(ROW, STOP.from, STOP.to, {}, STOP.unchanged);

const extend = (store: Awaited<ReturnType<typeof runningRow>>) => store.extend(ROW, { readMs: DEADLINE_MS, nextMs: LATER_MS, by: USER, atMs: NOW_MS });

describe('a join and a stop that both read the same running row, in a database with the real migration', () => {
  it('the join lands first: the stop finds the deadline moved and takes nothing', async () => {
    const store = await runningRow();

    const extended = await extend(store);
    const parked = await park(store);

    expect(extended).toMatchObject({ state: SandboxState.Running, deadlineAtMs: LATER_MS });
    expect(parked).toBeNull();
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Running);
  });

  it('the stop lands first: the join finds the row stopping and extends nothing', async () => {
    const store = await runningRow();

    const parked = await park(store);
    const extended = await extend(store);

    expect(parked).toMatchObject({ state: SandboxState.Stopping });
    expect(extended).toBeNull();
    expect((await store.byProject(PROJECT))).toMatchObject({ state: SandboxState.Stopping, deadlineAtMs: DEADLINE_MS });
  });
});
