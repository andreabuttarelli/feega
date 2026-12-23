import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = ['20261205120000_cloud_sandboxes.sql', '20261223140000_feega_machine_charges.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const SWITCH_ON = join(process.cwd(), 'docs/runbooks/agent37-switch-on.sql');
const ORG = '11111111-1111-4111-8111-111111111111';
const USER = '22222222-2222-4222-8222-222222222222';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const SHA = 'abc123def456';
const HASH = 'a'.repeat(64);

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
  insert into public.team_projects values ('${PROJECT}', '${ORG}', 'acme/site');
`;

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
  await db.exec(`insert into public.cloud_sandboxes (org_id, project_id, provider_name, region, repo, host_version, created_by) values ('${ORG}', '${PROJECT}', 'fs-vercel-1', 'fra1', 'acme/site', 'feega@0.9.1', '${USER}')`);
});

const apply = () => db.exec(readFileSync(SWITCH_ON, 'utf8'));

const insertProvider = (provider: string) =>
  db.query(`insert into public.cloud_sandboxes (org_id, project_id, provider, provider_name, region, repo, host_version, created_by) values ($1, gen_random_uuid(), $2, $3, 'eu', 'acme/site', 'feega@0.9.1', $4)`, [ORG, provider, `fs-${provider}`, USER]);

describe('the Agent37 switch-on SQL', () => {
  it('refuses an agent37 row before it runs and accepts it after', async () => {
    await expect(insertProvider('agent37')).rejects.toThrow();

    await apply();

    await expect(insertProvider('agent37')).rejects.toThrow(/foreign key|violates/i);
  });

  it('keeps the vercel rows and still refuses an unknown provider', async () => {
    await apply();
    await db.exec(`insert into public.team_projects values ('44444444-4444-4444-8444-444444444444', '${ORG}', 'acme/two')`);

    await expect(db.query(`insert into public.cloud_sandboxes (org_id, project_id, provider, provider_name, region, repo, host_version, created_by) values ($1, '44444444-4444-4444-8444-444444444444', 'nowhere', 'fs-x', 'eu', 'acme/two', 'v', $2)`, [ORG, USER])).rejects.toThrow(/provider_check/);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from public.cloud_sandboxes where provider = 'vercel'`)).rows[0].n).toBe(1);
  });

  it('accepts an agent37 sandbox row after it ran', async () => {
    await apply();
    await db.exec(`insert into public.team_projects values ('44444444-4444-4444-8444-444444444444', '${ORG}', 'acme/two')`);

    await db.query(`insert into public.cloud_sandboxes (org_id, project_id, provider, provider_name, region, repo, host_version, created_by) values ($1, '44444444-4444-4444-8444-444444444444', 'agent37', 'fs-agent37', 'eu', 'acme/two', 'v', $2)`, [ORG, USER]);

    expect((await db.query<{ provider: string }>(`select provider from public.cloud_sandboxes where provider_name = 'fs-agent37'`)).rows).toEqual([{ provider: 'agent37' }]);
  });

  it('runs twice without error and changes nothing the second time', async () => {
    await apply();
    await db.query(`insert into public.cloud_tarball_tickets (hash, org_id, repo, sha, expires_at) values ($1, $2, 'acme/site', $3, now() + interval '10 minutes')`, [HASH, ORG, SHA]);

    await apply();

    expect((await db.query<{ n: number }>(`select count(*)::int as n from public.cloud_tarball_tickets`)).rows[0].n).toBe(1);
  });

  it('creates the ticket table with row level security on and a hash that must be 64 characters', async () => {
    await apply();

    expect((await db.query<{ relrowsecurity: boolean }>(`select relrowsecurity from pg_class where oid = 'public.cloud_tarball_tickets'::regclass`)).rows[0].relrowsecurity).toBe(true);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from pg_policy where polrelid = 'public.cloud_tarball_tickets'::regclass`)).rows[0].n).toBe(0);
    await expect(db.query(`insert into public.cloud_tarball_tickets (hash, org_id, repo, sha, expires_at) values ('short', $1, 'acme/site', $2, now())`, [ORG, SHA])).rejects.toThrow();
  });

  it('sets a lock timeout and a statement timeout, and is one transaction', () => {
    const sql = readFileSync(SWITCH_ON, 'utf8');

    expect(sql).toMatch(/set local lock_timeout = '5s'/);
    expect(sql).toMatch(/set local statement_timeout = '60s'/);
    expect(sql.trim().startsWith('begin;')).toBe(true);
    expect(sql.trim().endsWith('commit;')).toBe(true);
  });
});
