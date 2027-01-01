import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const MIGRATIONS = ['20261231200000_personal_cloud_space.sql', '20261231210000_personal_space_rows.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const BY_PROJECT = ['cloud_sandbox_sessions', 'cloud_saved_work', 'cloud_project_env', 'agent_actions', 'project_presence'];
const BY_SESSION = ['share_members', 'share_comments', 'share_revisions', 'share_verdicts'];
const ORG = '11111111-1111-4111-8111-111111111111';
const ADA = '22222222-2222-4222-8222-222222222222';
const BOB = '33333333-3333-4333-8333-333333333333';

const linked = (table: string, column: string, type: string) => `
  create table public.${table} (id text primary key, ${column} ${type} not null);
  alter table public.${table} enable row level security;
  create policy team on public.${table} for select using (true);
`;

const STUBS = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table public.team_projects (id uuid primary key default gen_random_uuid(), org_id uuid, name text, repo text, created_by uuid);
  create table public.share_sessions (id text primary key, host_user_id uuid, visibility text constraint share_sessions_visibility_check check (visibility in ('link', 'org')));
  create table public.cloud_sandboxes (id text primary key, project_id uuid);
  alter table public.team_projects enable row level security;
  alter table public.share_sessions enable row level security;
  alter table public.cloud_sandboxes enable row level security;
  create policy team on public.team_projects for all using (true) with check (true);
  create policy team on public.share_sessions for select using (true);
  create policy team on public.cloud_sandboxes for select using (true);
  ${BY_PROJECT.map((table) => linked(table, 'project_id', 'uuid')).join('')}
  ${BY_SESSION.map((table) => linked(table, 'session_id', 'text')).join('')}
  create role person;
  grant usage on schema auth, public to person;
  grant select, insert, update on all tables in schema public to person;
  insert into auth.users values ('${ADA}'), ('${BOB}');
`;

let db: PGlite;

async function as<T>(person: string, sql: string): Promise<T[]> {
  await db.exec(`set role person; set test.uid = '${person}';`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec('reset role;');
  }
}

const insertFor = (creator: string, owner: string) => `insert into public.team_projects (org_id, name, created_by, personal_of) values ('${ORG}', 'mine', '${creator}', '${owner}')`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
  await as(ADA, insertFor(ADA, ADA));
  await db.exec(`
    insert into public.team_projects (org_id, name, created_by) values ('${ORG}', 'shop', '${ADA}');
    insert into public.cloud_sandboxes select name, id from public.team_projects;
    insert into public.share_sessions values ('mine', '${ADA}', 'own'), ('shop', '${ADA}', 'org');
    ${BY_PROJECT.map((table) => `insert into public.${table} select name, id from public.team_projects;`).join('\n')}
    ${BY_SESSION.map((table) => `insert into public.${table} select id, id from public.share_sessions;`).join('\n')}
  `);
});

describe('the personal space, in a real Postgres', () => {
  it.each([
    ['team_projects', 'name'],
    ['share_sessions', 'id'],
    ['cloud_sandboxes', 'id'],
    ...[...BY_PROJECT, ...BY_SESSION].map((table) => [table, 'id'])
  ])('keeps %s of a person from a colleague', async (table, column) => {
    const read = `select ${column} as name from public.${table} order by 1`;

    expect(await as(ADA, read)).toEqual([{ name: 'mine' }, { name: 'shop' }]);
    expect(await as(BOB, read)).toEqual([{ name: 'shop' }]);
  });

  it('is one per person, and nobody makes one for somebody else', async () => {
    await expect(as(ADA, insertFor(ADA, ADA))).rejects.toThrow('team_projects_personal_key');
    await expect(as(BOB, insertFor(ADA, ADA))).rejects.toThrow('row-level security');
  });
});
