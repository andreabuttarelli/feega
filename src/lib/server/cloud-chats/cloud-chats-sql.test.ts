import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = ['supabase/migrations/20270101140000_cloud_chats.sql', 'supabase/migrations/20270101180000_cloud_chats_own.sql'].map((file) => join(process.cwd(), file));
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';
const BOB = '33333333-3333-4333-8333-333333333334';
const CHAT = '44444444-4444-4444-8444-444444444444';
const CHAT_BOB = '44444444-4444-4444-8444-444444444445';

const STUBS = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create table public.orgs (id uuid primary key);
  create table public.team_projects (id uuid primary key, org_id uuid references public.orgs (id));
  create role anon;
  create role authenticated;
  create role service_role;
  insert into auth.users values ('${USER}'), ('${BOB}');
  insert into public.orgs values ('${ORG}');
  insert into public.team_projects values ('${PROJECT}', '${ORG}');
`;

const migrated = async (): Promise<PGlite> => {
  const db = new PGlite();
  await db.exec(STUBS);
  for (const migration of MIGRATIONS) {
    await db.exec(readFileSync(migration, 'utf8'));
  }

  return db;
};

let db: PGlite;

beforeEach(async () => {
  db = await migrated();
});

const insertChat = (id = CHAT, author = USER) =>
  db.query(`insert into public.cloud_chats (id, org_id, project_id, created_by, agent_name, machine_chat) values ($1, $2, $3, $4, $5, $6)`, [id, ORG, PROJECT, author, 'claude', 'mc-1']);

const insertTurn = (mid: string, role: string, sealed = 'v1.abc', chat = CHAT) =>
  db.query(`insert into public.cloud_chat_turns (chat_id, org_id, mid, role, author_id, sealed) values ($1, $2, $3, $4, $5, $6)`, [chat, ORG, mid, role, USER, sealed]);

describe('cloud_chats migrations in postgres', () => {
  it('is idempotent when applied twice', async () => {
    for (const migration of MIGRATIONS) {
      await expect(db.exec(readFileSync(migration, 'utf8'))).resolves.toBeDefined();
    }
  });

  it('enables RLS with no policies and revokes anon and authenticated access', async () => {
    const rls = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname in ('cloud_chats', 'cloud_chat_turns') order by relname`
    );
    expect(rls.rows).toEqual([
      { relname: 'cloud_chat_turns', relrowsecurity: true },
      { relname: 'cloud_chats', relrowsecurity: true }
    ]);

    const policies = await db.query(`select policyname from pg_policies where tablename in ('cloud_chats', 'cloud_chat_turns')`);
    expect(policies.rows).toEqual([]);

    const grants = await db.query(
      `select grantee, table_name, privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name in ('cloud_chats', 'cloud_chat_turns') and grantee in ('anon', 'authenticated')`
    );
    expect(grants.rows).toEqual([]);
  });

  it('rejects duplicate (chat_id, mid, role) turns', async () => {
    await insertChat();
    await insertTurn('m1', 'user');

    await expect(insertTurn('m1', 'user')).rejects.toThrow();
    await expect(insertTurn('m1', 'assistant')).resolves.toBeDefined();
  });

  it('enforces role and length checks', async () => {
    await insertChat();

    await expect(insertTurn('m1', 'system')).rejects.toThrow();
    await expect(insertTurn('x'.repeat(81), 'user')).rejects.toThrow();
    await expect(insertTurn('m2', 'user', 'v1.' + 'a'.repeat(260000))).rejects.toThrow();
    await expect(
      db.query(`insert into public.cloud_chats (id, org_id, project_id, created_by, agent_name) values ('55555555-5555-4555-8555-555555555555', $1, $2, $3, $4)`, [ORG, PROJECT, USER, 'a'.repeat(61)])
    ).rejects.toThrow();
  });

  it('cascades turn deletion when a chat is deleted', async () => {
    await insertChat();
    await insertTurn('m1', 'user');
    await db.query(`delete from public.cloud_chats where id = $1`, [CHAT]);

    const remaining = await db.query(`select count(*)::int as count from public.cloud_chat_turns`);
    expect(remaining.rows).toEqual([{ count: 0 }]);
  });

  it('lists the first question and the pending count past a thousand turns', async () => {
    await insertChat();
    await db.query(
      `insert into public.cloud_chat_turns (chat_id, org_id, mid, role, sealed, moved_at)
       select $1, $2, 'm' || n, 'user', 'v1.' || n, case when n <= 100 then now() end from generate_series(1, 1500) n`,
      [CHAT, ORG]
    );

    const listed = await db.query<{ first_mid: string; first_sealed: string; pending: number }>(`select * from public.cloud_chat_list($1, $2, 200)`, [PROJECT, USER]);
    expect(listed.rows).toHaveLength(1);
    expect(listed.rows[0]).toMatchObject({ first_mid: 'm1', first_sealed: 'v1.1', pending: 1400 });
  });

  it('lists only the chats written by the author', async () => {
    await insertChat(CHAT, USER);
    await insertChat(CHAT_BOB, BOB);

    const ada = await db.query<{ id: string }>(`select id from public.cloud_chat_list($1, $2, 200)`, [PROJECT, USER]);
    const bob = await db.query<{ id: string }>(`select id from public.cloud_chat_list($1, $2, 200)`, [PROJECT, BOB]);
    expect(ada.rows).toEqual([{ id: CHAT }]);
    expect(bob.rows).toEqual([{ id: CHAT_BOB }]);
  });

  it('keeps the list away from signed in people and grants it to service_role', async () => {
    const open = await db.query(`select has_function_privilege('authenticated', 'public.cloud_chat_list(uuid, uuid, integer)', 'execute') as allowed`);
    const machine = await db.query(`select has_function_privilege('service_role', 'public.cloud_chat_list(uuid, uuid, integer)', 'execute') as allowed`);
    const old = await db.query<{ found: string | null }>(`select to_regprocedure('public.cloud_chat_list(uuid, integer)') as found`);
    expect(open.rows).toEqual([{ allowed: false }]);
    expect(machine.rows).toEqual([{ allowed: true }]);
    expect(old.rows).toEqual([{ found: null }]);
  });
});
