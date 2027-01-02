import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const migration = (name: string) => readFileSync(join(process.cwd(), 'supabase/migrations', name), 'utf8');
const LIMITS = '20270102120000_host_write_limits.sql';
const ORG = '11111111-1111-4111-8111-111111111111';
const OWNER = '33333333-3333-4333-8333-333333333331';
const MATE = '33333333-3333-4333-8333-333333333332';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const HID = 'abcdefghij';

const STUBS = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  grant usage on schema auth, public to anon, authenticated, service_role;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create table public.orgs (id uuid primary key);
  create table public.orgs_members (org_id uuid, user_id uuid, role text);
  create function public.auth_org_ids() returns setof uuid language sql stable security definer set search_path = public as $$ select org_id from orgs_members where user_id = auth.uid() $$;
  create function public.auth_editor_org_ids() returns setof uuid language sql stable security definer set search_path = public as $$ select org_id from orgs_members where user_id = auth.uid() and role in ('owner', 'admin', 'developer') $$;
  create function public.auth_admin_org_ids() returns setof uuid language sql stable security definer set search_path = public as $$ select org_id from orgs_members where user_id = auth.uid() and role in ('owner', 'admin') $$;
  insert into auth.users values ('${OWNER}'), ('${MATE}'), ('${ADMIN}');
  insert into public.orgs values ('${ORG}');
  insert into public.orgs_members values ('${ORG}', '${OWNER}', 'developer'), ('${ORG}', '${MATE}', 'developer'), ('${ORG}', '${ADMIN}', 'admin');
`;

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const name of ['20261218130000_hosts.sql', '20261220160000_hosts_pairing.sql', LIMITS]) {
    await db.exec(migration(name));
  }
  await db.exec(`insert into public.hosts (id, org_id, owner_user_id, name, pairing_code) values ('${HID}', '${ORG}', '${OWNER}', 'Studio', 'ABCD-EFGH');
    insert into public.host_members (host_id, org_id, user_id, role) values ('${HID}', '${ORG}', '${MATE}', 'editor')`);
});

const as = async (role: string, uid: string, sql: string) => {
  await db.exec(`set test.uid = '${uid}'; set role ${role}`);
  try {
    return (await db.query(sql)).affectedRows;
  } finally {
    await db.exec('reset role');
  }
};

const change = (uid: string, set: string, table = 'hosts') => as('authenticated', uid, `update public.${table} set ${set}`);

const OWNER_ONLY = ['shared = false', 'remote_enabled = true', 'paired_at = now()', 'pairing_code = null'];
const NEVER = [`owner_user_id = '${ADMIN}'`, `org_id = '${ORG}'`, "id = 'klmnopqrst'", "kind = 'cloud'", "public_key = 'other'", "version = '9'", "platform = 'x'", 'last_seen_at = now()', 'created_at = now()'];

describe('which fields of a computer can change', () => {
  it('is idempotent when applied twice', async () => {
    await expect(db.exec(migration(LIMITS))).resolves.toBeDefined();
  });

  it.each([...OWNER_ONLY, "name = 'Mine'", 'revoked_at = now()'])('lets the owner set %s', async (set) => {
    expect(await change(OWNER, set)).toBe(1);
  });

  it.each(["name = 'Team'", 'revoked_at = now()'])('lets an admin set %s', async (set) => {
    expect(await change(ADMIN, set)).toBe(1);
  });

  it.each(OWNER_ONLY)('stops an admin setting %s', async (set) => {
    await expect(change(ADMIN, set)).rejects.toThrow('only the owner');
  });

  it.each(NEVER)('stops everyone setting %s', async (set) => {
    for (const uid of [OWNER, ADMIN]) {
      await expect(change(uid, set)).rejects.toThrow('permission denied');
    }
  });

  it('keeps a removed computer removed', async () => {
    await change(OWNER, 'revoked_at = now()');

    await expect(change(ADMIN, 'revoked_at = null')).rejects.toThrow('stays removed');
    await expect(change(OWNER, 'revoked_at = null')).rejects.toThrow('stays removed');
  });

  it('changes nothing for a teammate', async () => {
    expect(await change(MATE, "name = 'Theirs'")).toBe(0);
  });

  it('refuses anon', async () => {
    await expect(as('anon', '', "update public.hosts set name = 'x'")).rejects.toThrow('permission denied');
  });

  it('leaves the app key unlimited', async () => {
    expect(await as('service_role', '', `update public.hosts set version = '9', last_seen_at = now(), remote_enabled = true, revoked_at = null`)).toBe(1);
  });

  it('lets an admin change the role of a person and remove them', async () => {
    expect(await change(ADMIN, "role = 'viewer', removed_at = now()", 'host_members')).toBe(1);
  });

  it.each([`user_id = '${ADMIN}'`, "host_id = 'klmnopqrst'", `org_id = '${ORG}'`])('stops an admin setting %s of a person', async (set) => {
    await expect(change(ADMIN, set, 'host_members')).rejects.toThrow('permission denied');
  });
});
