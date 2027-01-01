import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = [
  'supabase/migrations/20270101140000_cloud_chats.sql',
  'supabase/migrations/20270101180000_cloud_chats_own.sql',
  'supabase/migrations/20270102090000_cloud_chat_pictures.sql'
].map((file) => join(process.cwd(), file));
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '11111111-1111-4111-8111-111111111112';
const PROJECT = '22222222-2222-4222-8222-222222222222';
const FOREIGN_PROJECT = '22222222-2222-4222-8222-222222222223';
const USER = '33333333-3333-4333-8333-333333333333';
const OTHER_USER = '33333333-3333-4333-8333-333333333334';
const CHAT = '44444444-4444-4444-8444-444444444444';
const CHAT_NEW = '44444444-4444-4444-8444-444444444445';
const PICTURE = '55555555-5555-4555-8555-555555555555';

const STUBS = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create table public.orgs (id uuid primary key);
  create table public.team_projects (id uuid primary key, org_id uuid references public.orgs (id));
  create role anon;
  create role authenticated;
  create role service_role;
  insert into auth.users values ('${USER}'), ('${OTHER_USER}');
  insert into public.orgs values ('${ORG}'), ('${OTHER_ORG}');
  insert into public.team_projects values ('${PROJECT}', '${ORG}'), ('${FOREIGN_PROJECT}', '${OTHER_ORG}');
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

const insertChat = (id = CHAT, createdBy = USER) =>
  db.query(`insert into public.cloud_chats (id, org_id, project_id, created_by) values ($1, $2, $3, $4)`, [id, ORG, PROJECT, createdBy]);

const insertPicture = (id = PICTURE, chat: string | null = null, org = ORG) =>
  db.query(
    `insert into public.cloud_chat_pictures (id, org_id, project_id, author_id, chat_id, mid, mime_type, sealed, used_at, created_at)
     values ($1, $2, $3, $4, $5, $6, 'image/png', 'v1.abc', $7, now())`,
    [id, org, PROJECT, USER, chat, chat ? 'm1' : null, chat ? new Date().toISOString() : null]
  );

describe('cloud_chat_pictures migration in postgres', () => {
  it('is idempotent when applied twice', async () => {
    for (const migration of MIGRATIONS) {
      await expect(db.exec(readFileSync(migration, 'utf8'))).resolves.toBeDefined();
    }
  });

  it('enables RLS with no policies and revokes anon and authenticated access', async () => {
    const rls = await db.query<{ relrowsecurity: boolean }>(`select relrowsecurity from pg_class where relname = 'cloud_chat_pictures'`);
    const policies = await db.query(`select policyname from pg_policies where tablename = 'cloud_chat_pictures'`);
    const grants = await db.query(
      `select grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name = 'cloud_chat_pictures' and grantee in ('anon', 'authenticated')`
    );

    expect(rls.rows).toEqual([{ relrowsecurity: true }]);
    expect(policies.rows).toEqual([]);
    expect(grants.rows).toEqual([]);
  });

  it('removes pictures when their chat is deleted', async () => {
    await insertChat();
    await insertPicture(PICTURE, CHAT);
    await db.query(`delete from public.cloud_chats where id = $1`, [CHAT]);

    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_pictures`)).rows).toEqual([{ count: 0 }]);
  });

  it('removes pictures when their project is deleted', async () => {
    await insertPicture();
    await db.query(`delete from public.team_projects where id = $1`, [PROJECT]);

    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_pictures`)).rows).toEqual([{ count: 0 }]);
  });

  it('saves turns and binds their pictures together and refuses a picture bound elsewhere without saving turns', async () => {
    await insertChat(CHAT);
    await insertPicture(PICTURE);
    const turns = [{ mid: 'm1', role: 'user', sealed: 'v1.abc', pictures: [PICTURE] }];
    const saved = await db.query<{ ok: boolean }>(`select public.cloud_chat_append($1, $2, $3, $4, $5::jsonb) as ok`, [CHAT, ORG, USER, new Date().toISOString(), JSON.stringify(turns)]);

    expect(saved.rows).toEqual([{ ok: true }]);
    expect((await db.query(`select chat_id, mid, position from public.cloud_chat_pictures where id = $1`, [PICTURE])).rows).toEqual([{ chat_id: CHAT, mid: 'm1', position: 0 }]);
    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_turns`)).rows).toEqual([{ count: 1 }]);

    const refused = await db.query<{ ok: boolean }>(`select public.cloud_chat_append($1, $2, $3, $4, $5::jsonb) as ok`, [
      CHAT,
      ORG,
      USER,
      new Date().toISOString(),
      JSON.stringify([{ mid: 'm2', role: 'user', sealed: 'v1.abc', pictures: [PICTURE] }])
    ]);
    expect(refused.rows).toEqual([{ ok: false }]);
    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_turns where mid = 'm2'`)).rows).toEqual([{ count: 0 }]);
  });

  it('keeps the append function away from signed in people', async () => {
    const open = await db.query(`select has_function_privilege('authenticated', 'public.cloud_chat_append(uuid, uuid, uuid, timestamptz, jsonb)', 'execute') as allowed`);
    const machine = await db.query(`select has_function_privilege('service_role', 'public.cloud_chat_append(uuid, uuid, uuid, timestamptz, jsonb)', 'execute') as allowed`);
    const saveOpen = await db.query(`select has_function_privilege('authenticated', 'public.cloud_chat_save(uuid, uuid, uuid, uuid, text, text, timestamptz, jsonb)', 'execute') as allowed`);
    const saveMachine = await db.query(`select has_function_privilege('service_role', 'public.cloud_chat_save(uuid, uuid, uuid, uuid, text, text, timestamptz, jsonb)', 'execute') as allowed`);

    expect(open.rows).toEqual([{ allowed: false }]);
    expect(machine.rows).toEqual([{ allowed: true }]);
    expect(saveOpen.rows).toEqual([{ allowed: false }]);
    expect(saveMachine.rows).toEqual([{ allowed: true }]);
  });

  it('creates the chat, its turns and its pictures together and leaves no chat when a picture is refused', async () => {
    await insertPicture(PICTURE);
    const turns = [{ mid: 'm1', role: 'user', sealed: 'v1.abc', pictures: [PICTURE] }];
    const saved = await db.query<{ ok: boolean }>(
      `select public.cloud_chat_save($1, $2, $3, $4, $5, $6, $7, $8::jsonb) as ok`,
      [CHAT, ORG, PROJECT, USER, 'claude', 'mc-1', new Date().toISOString(), JSON.stringify(turns)]
    );

    expect(saved.rows).toEqual([{ ok: true }]);
    expect((await db.query(`select agent_name, machine_chat from public.cloud_chats where id = $1`, [CHAT])).rows).toEqual([{ agent_name: 'claude', machine_chat: 'mc-1' }]);
    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_turns where chat_id = $1`, [CHAT])).rows).toEqual([{ count: 1 }]);
    expect((await db.query(`select chat_id, mid from public.cloud_chat_pictures where id = $1`, [PICTURE])).rows).toEqual([{ chat_id: CHAT, mid: 'm1' }]);

    const refused = await db.query<{ ok: boolean }>(
      `select public.cloud_chat_save($1, $2, $3, $4, $5, $6, $7, $8::jsonb) as ok`,
      [CHAT_NEW, ORG, PROJECT, USER, 'claude', 'mc-2', new Date().toISOString(), JSON.stringify(turns)]
    );

    expect(refused.rows).toEqual([{ ok: false }]);
    expect((await db.query(`select id from public.cloud_chats where id = $1`, [CHAT_NEW])).rows).toEqual([]);
    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_turns where chat_id = $1`, [CHAT_NEW])).rows).toEqual([{ count: 0 }]);
  });

  it('refuses to save or append into a chat another person created and writes nothing', async () => {
    await insertChat(CHAT, OTHER_USER);
    await insertPicture(PICTURE);
    const turns = [{ mid: 'm1', role: 'user', sealed: 'v1.abc', pictures: [PICTURE] }];
    const now = new Date().toISOString();
    const saved = await db.query<{ ok: boolean }>(
      `select public.cloud_chat_save($1, $2, $3, $4, $5, $6, $7, $8::jsonb) as ok`,
      [CHAT, ORG, PROJECT, USER, 'claude', 'mc-1', now, JSON.stringify(turns)]
    );
    const appended = await db.query<{ ok: boolean }>(
      `select public.cloud_chat_append($1, $2, $3, $4, $5::jsonb) as ok`,
      [CHAT, ORG, USER, now, JSON.stringify(turns)]
    );

    expect(saved.rows).toEqual([{ ok: false }]);
    expect(appended.rows).toEqual([{ ok: false }]);
    expect((await db.query(`select created_by, agent_name, machine_chat from public.cloud_chats where id = $1`, [CHAT])).rows).toEqual([
      { created_by: OTHER_USER, agent_name: null, machine_chat: null }
    ]);
    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_turns where chat_id = $1`, [CHAT])).rows).toEqual([{ count: 0 }]);
    expect((await db.query(`select chat_id, mid from public.cloud_chat_pictures where id = $1`, [PICTURE])).rows).toEqual([{ chat_id: null, mid: null }]);
  });

  it('refuses a project and a picture that do not belong to the org', async () => {
    const now = new Date().toISOString();
    const foreignProject = await db.query<{ ok: boolean }>(
      `select public.cloud_chat_save($1, $2, $3, $4, $5, $6, $7, $8::jsonb) as ok`,
      [CHAT, ORG, FOREIGN_PROJECT, USER, 'claude', 'mc-1', now, JSON.stringify([])]
    );

    expect(foreignProject.rows).toEqual([{ ok: false }]);
    expect((await db.query(`select id from public.cloud_chats where id = $1`, [CHAT])).rows).toEqual([]);

    await insertPicture(PICTURE, null, OTHER_ORG);
    const turns = [{ mid: 'm1', role: 'user', sealed: 'v1.abc', pictures: [PICTURE] }];
    const foreignPicture = await db.query<{ ok: boolean }>(
      `select public.cloud_chat_save($1, $2, $3, $4, $5, $6, $7, $8::jsonb) as ok`,
      [CHAT_NEW, ORG, PROJECT, USER, 'claude', 'mc-2', now, JSON.stringify(turns)]
    );

    expect(foreignPicture.rows).toEqual([{ ok: false }]);
    expect((await db.query(`select id from public.cloud_chats where id = $1`, [CHAT_NEW])).rows).toEqual([]);
    expect((await db.query<{ count: number }>(`select count(*)::int as count from public.cloud_chat_turns where chat_id = $1`, [CHAT_NEW])).rows).toEqual([{ count: 0 }]);
    expect((await db.query(`select chat_id from public.cloud_chat_pictures where id = $1`, [PICTURE])).rows).toEqual([{ chat_id: null }]);
  });

  it('stores unused pictures without a chat and rejects a fifth position', async () => {
    await expect(insertPicture()).resolves.toBeDefined();
    await insertChat();
    await expect(insertPicture('66666666-6666-4666-8666-666666666666', CHAT)).resolves.toBeDefined();
    await expect(
      db.query(
        `insert into public.cloud_chat_pictures (id, org_id, project_id, author_id, chat_id, position, mime_type, sealed)
         values ('77777777-7777-4777-8777-777777777777', $1, $2, $3, $4, 4, 'image/png', 'v1.abc')`,
        [ORG, PROJECT, USER, CHAT]
      )
    ).rejects.toThrow();
  });
});
