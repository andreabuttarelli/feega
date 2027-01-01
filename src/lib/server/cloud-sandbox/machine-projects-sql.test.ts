import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { beforeAll, describe, expect, it } from 'vitest';

const MIGRATIONS = ['20261231200000_personal_cloud_space.sql', '20270101120000_cloud_machine_projects.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '11111111-1111-4111-8111-111111111112';
const ADA = '22222222-2222-4222-8222-222222222222';
const BOB = '33333333-3333-4333-8333-333333333333';
const CARA = '44444444-4444-4444-8444-444444444444';
const PERSONAL_A = '55555555-5555-4555-8555-555555555555';
const SHOP_A = '66666666-6666-4666-8666-666666666666';
const BLOG_A = '77777777-7777-4777-8777-777777777777';
const PERSONAL_B = '88888888-8888-4888-8888-888888888888';
const PROJECT_C = '99999999-9999-4999-8999-999999999999';
const SANDBOX_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SANDBOX_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ROW_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const STUBS = `
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table public.orgs (id uuid primary key);
  create table public.orgs_members (org_id uuid not null, user_id uuid not null, primary key (org_id, user_id));
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select org_id from public.orgs_members where user_id = auth.uid() $$;
  create table public.team_projects (id uuid primary key default gen_random_uuid(), org_id uuid, name text, repo text, created_by uuid);
  create table public.share_sessions (id text primary key, host_user_id uuid, visibility text constraint share_sessions_visibility_check check (visibility in ('link', 'org')));
  create table public.cloud_sandboxes (id uuid primary key, project_id uuid);
  alter table public.team_projects enable row level security;
  alter table public.share_sessions enable row level security;
  alter table public.cloud_sandboxes enable row level security;
  create policy team on public.team_projects for all using (true) with check (true);
  create policy team on public.share_sessions for select using (true);
  create policy team on public.cloud_sandboxes for select using (true);
  grant usage on schema auth, public to anon, authenticated;
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
`;

const SEED = `
  insert into auth.users (id) values ('${ADA}'), ('${BOB}'), ('${CARA}');
  insert into public.orgs (id) values ('${ORG_A}'), ('${ORG_B}');
  insert into public.orgs_members (org_id, user_id) values
    ('${ORG_A}', '${ADA}'),
    ('${ORG_A}', '${BOB}'),
    ('${ORG_B}', '${CARA}');
  insert into public.team_projects (id, org_id, name, repo, created_by) values
    ('${PERSONAL_A}', '${ORG_A}', 'ada-space', null, '${ADA}'),
    ('${SHOP_A}', '${ORG_A}', 'shop', 'acme/shop', '${ADA}'),
    ('${BLOG_A}', '${ORG_A}', 'blog', 'acme/blog', '${ADA}'),
    ('${PERSONAL_B}', '${ORG_A}', 'bob-space', null, '${BOB}'),
    ('${PROJECT_C}', '${ORG_B}', 'cara-space', null, '${CARA}');
  update public.team_projects set personal_of = '${ADA}' where id = '${PERSONAL_A}';
  update public.team_projects set personal_of = '${BOB}' where id = '${PERSONAL_B}';
  update public.team_projects set personal_of = '${CARA}' where id = '${PROJECT_C}';
  insert into public.cloud_sandboxes (id, project_id) values
    ('${SANDBOX_A}', '${PERSONAL_A}'),
    ('${SANDBOX_B}', '${PERSONAL_B}');
  insert into public.share_sessions (id, host_user_id, visibility) values ('share-a', '${ADA}', 'own'), ('share-b', '${BOB}', 'own');
  insert into public.cloud_machine_projects (id, sandbox_id, project_id, org_id, state, port, share_session_id, created_by)
    values ('${ROW_A}', '${SANDBOX_A}', '${SHOP_A}', '${ORG_A}', 'running', 4702, 'share-a', '${ADA}');
`;

let db: PGlite;

async function as<T>(role: string, person: string | null, sql: string): Promise<T[]> {
  await db.exec(`set role ${role}; set test.uid = '${person ?? ''}';`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec('reset role;');
  }
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
  await db.exec(SEED);
});

describe('the machine projects table, in a real Postgres', () => {
  it('shows a row only to the person whose space owns the sandbox and only in their team', async () => {
    const read = 'select id from public.cloud_machine_projects order by 1';

    expect(await as('authenticated', ADA, read)).toEqual([{ id: ROW_A }]);
    expect(await as('authenticated', BOB, read)).toEqual([]);
    expect(await as('authenticated', CARA, read)).toEqual([]);
  });

  it('lets anon read nothing and nobody write', async () => {
    const insert = `insert into public.cloud_machine_projects (sandbox_id, project_id, org_id, port, created_by) values ('${SANDBOX_A}', '${BLOG_A}', '${ORG_A}', 4703, '${ADA}')`;

    await expect(as('anon', null, 'select id from public.cloud_machine_projects')).rejects.toThrow(/permission denied/i);
    await expect(as('authenticated', ADA, insert)).rejects.toThrow(/permission denied/i);
    await expect(as('authenticated', ADA, `update public.cloud_machine_projects set state = 'failed' where id = '${ROW_A}'`)).rejects.toThrow(/permission denied/i);
    await expect(as('authenticated', ADA, `delete from public.cloud_machine_projects where id = '${ROW_A}'`)).rejects.toThrow(/permission denied/i);
  });

  it('keeps one row per project on a sandbox', async () => {
    const insert = `insert into public.cloud_machine_projects (sandbox_id, project_id, org_id, port, created_by) values ('${SANDBOX_A}', '${SHOP_A}', '${ORG_A}', 4705, '${ADA}')`;

    await expect(db.query(insert)).rejects.toThrow('cloud_machine_projects_sandbox_project_key');
  });

  it('keeps one project per port on a sandbox', async () => {
    const insert = `insert into public.cloud_machine_projects (sandbox_id, project_id, org_id, port, created_by) values ('${SANDBOX_A}', '${BLOG_A}', '${ORG_A}', 4702, '${ADA}')`;

    await expect(db.query(insert)).rejects.toThrow('cloud_machine_projects_sandbox_port_key');
  });

  it('keeps one share session per row', async () => {
    const insert = `insert into public.cloud_machine_projects (sandbox_id, project_id, org_id, port, share_session_id, created_by) values ('${SANDBOX_A}', '${BLOG_A}', '${ORG_A}', 4703, 'share-a', '${ADA}')`;

    await expect(db.query(insert)).rejects.toThrow('cloud_machine_projects_share_key');
  });
});
