import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATION = join(process.cwd(), 'supabase/migrations/20270102110000_host_projects.sql');
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '11111111-1111-4111-8111-111111111112';
const OWNER = '33333333-3333-4333-8333-333333333331';
const MATE = '33333333-3333-4333-8333-333333333332';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const OUTSIDER = '33333333-3333-4333-8333-333333333334';
const HID = 'abcdefghij';

const STUBS = `
  create schema auth;
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  grant usage on schema auth, public to anon, authenticated, service_role;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table public.orgs (id uuid primary key);
  create table public.orgs_members (org_id uuid, user_id uuid);
  create function public.auth_org_ids() returns setof uuid language sql stable security definer set search_path = public as $$ select org_id from orgs_members where user_id = auth.uid() $$;
  create table public.hosts (id text primary key, org_id uuid references public.orgs (id), owner_user_id uuid, revoked_at timestamptz);
  alter table public.hosts enable row level security;
  create policy hosts_read on public.hosts for select using (org_id in (select public.auth_org_ids()));
  grant select on public.hosts to anon, authenticated;
  grant select, delete on public.hosts to service_role;
  insert into public.orgs values ('${ORG}'), ('${OTHER_ORG}');
  insert into public.orgs_members values ('${ORG}', '${OWNER}'), ('${ORG}', '${MATE}'), ('${ORG}', '${ADMIN}'), ('${OTHER_ORG}', '${OUTSIDER}');
  insert into public.hosts values ('${HID}', '${ORG}', '${OWNER}', null);
  alter default privileges in schema public grant all on tables to anon, authenticated;
`;

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  await db.exec(`set role service_role; insert into public.host_projects (host_id, org_id, projects) values ('${HID}', '${ORG}', '[]'); reset role`);
});

const as = async (role: string, uid: string, sql: string) => {
  await db.exec(`set test.uid = '${uid}'; set role ${role}`);
  try {
    return (await db.query(sql)).rows;
  } finally {
    await db.exec('reset role');
  }
};

const seenBy = (uid: string) => as('authenticated', uid, 'select host_id from public.host_projects');

describe('who reads the projects of a computer', () => {
  it('is idempotent when applied twice', async () => {
    await expect(db.exec(readFileSync(MIGRATION, 'utf8'))).resolves.toBeDefined();
  });

  it('shows the row to its owner', async () => {
    expect(await seenBy(OWNER)).toEqual([{ host_id: HID }]);
  });

  it.each([
    ['a teammate', MATE],
    ['an admin', ADMIN],
    ['an outsider', OUTSIDER]
  ])('shows nothing to %s', async (_who, uid) => {
    expect(await seenBy(uid)).toEqual([]);
  });

  it('refuses anon', async () => {
    await expect(as('anon', '', 'select * from public.host_projects')).rejects.toThrow('permission denied');
  });

  it('shows nothing to an owner who left the org', async () => {
    await db.exec(`delete from public.orgs_members where user_id = '${OWNER}'`);

    expect(await seenBy(OWNER)).toEqual([]);
  });

  it('shows nothing of a revoked computer', async () => {
    await db.exec('update public.hosts set revoked_at = now()');

    expect(await seenBy(OWNER)).toEqual([]);
  });

  it('goes away with the computer', async () => {
    await db.exec('delete from public.hosts');

    expect((await db.query('select * from public.host_projects')).rows).toEqual([]);
  });

  it.each([
    `insert into public.host_projects (host_id, org_id) values ('klmnopqrst', '${ORG}')`,
    `update public.host_projects set projects = '[]'`,
    'delete from public.host_projects'
  ])('refuses a write by the owner: %s', async (sql) => {
    await expect(as('authenticated', OWNER, sql)).rejects.toThrow('permission denied');
  });
});
