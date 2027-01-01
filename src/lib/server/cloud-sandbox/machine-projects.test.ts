import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { describe, expect, it } from 'vitest';
import { machineProjectsDb } from './machine-projects';
import { SandboxState } from './states';
import { pgliteDb } from './testing/pglite-db';

const MIGRATION = join(process.cwd(), 'supabase/migrations/20270101120000_cloud_machine_projects.sql');
const ORG = '11111111-1111-4111-8111-111111111111';
const ADA = '22222222-2222-4222-8222-222222222222';
const PERSONAL = '33333333-3333-4333-8333-333333333333';
const SANDBOX = '44444444-4444-4444-8444-444444444444';
const STARTED_MS = Date.parse('2027-01-01T12:00:00.000Z');

const STUBS = `
  create role anon;
  create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table auth.users (id uuid primary key);
  create table public.orgs (id uuid primary key);
  create table public.orgs_members (org_id uuid not null, user_id uuid not null);
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select org_id from public.orgs_members where user_id = auth.uid() $$;
  create table public.team_projects (id uuid primary key default gen_random_uuid(), org_id uuid, name text, personal_of uuid);
  create table public.share_sessions (id text primary key);
  create table public.cloud_sandboxes (id uuid primary key, project_id uuid);
  insert into auth.users (id) values ('${ADA}');
  insert into public.orgs (id) values ('${ORG}');
  insert into public.team_projects (id, org_id, name, personal_of) values ('${PERSONAL}', '${ORG}', 'space', '${ADA}');
  insert into public.cloud_sandboxes (id, project_id) values ('${SANDBOX}', '${PERSONAL}');
`;

async function open() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(STUBS);
  await db.exec(readFileSync(MIGRATION, 'utf8'));

  return { db, store: machineProjectsDb(pgliteDb(db)) };
}

async function addProject(db: PGlite, name: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(`insert into public.team_projects (org_id, name) values ($1, $2) returning id`, [ORG, name]);

  return rows[0].id;
}

describe('before the table exists', () => {
  it('lists no projects, so every machine keeps being saved as today', async () => {
    const db = await PGlite.create({ extensions: { pgcrypto } });
    await db.exec(STUBS);
    const store = machineProjectsDb(pgliteDb(db));

    expect(await store.list(SANDBOX)).toEqual([]);
    expect(await store.sharesOf(PERSONAL)).toEqual([]);
  });

  it('still refuses to guess when the table cannot be read', async () => {
    const { db, store } = await open();
    await db.exec('alter table public.cloud_machine_projects rename column port to door; alter table public.cloud_machine_projects rename column sandbox_id to box;');

    await expect(store.list(SANDBOX)).rejects.toThrow('cloud machine projects');
  });
});

describe('claiming a project on a sandbox', () => {
  it('claims the lowest free port and returns the same row to a second claim', async () => {
    const { db, store } = await open();
    const project = await addProject(db, 'shop');

    const row = await store.claim(SANDBOX, project, ORG, ADA);

    expect(row).toMatchObject({ sandboxId: SANDBOX, projectId: project, orgId: ORG, port: 4702, state: SandboxState.Creating, createdBy: ADA });
    expect(await store.claim(SANDBOX, project, ORG, ADA)).toEqual(row);
    expect(await store.find(SANDBOX, project)).toEqual(row);
    expect(await store.list(SANDBOX)).toEqual([row]);
  });

  it('reuses the lowest port when a lower one is freed', async () => {
    const { db, store } = await open();
    const first = await store.claim(SANDBOX, await addProject(db, 'one'), ORG, ADA);
    const second = await store.claim(SANDBOX, await addProject(db, 'two'), ORG, ADA);
    await store.claim(SANDBOX, await addProject(db, 'three'), ORG, ADA);

    await db.query(`delete from public.cloud_machine_projects where id = $1`, [second!.id]);

    expect(first!.port).toBe(4702);
    expect((await store.claim(SANDBOX, await addProject(db, 'four'), ORG, ADA))!.port).toBe(4703);
  });

  it('gives racing claims one row each on different ports', async () => {
    const { db, store } = await open();
    const projects = [await addProject(db, 'one'), await addProject(db, 'two'), await addProject(db, 'three'), await addProject(db, 'four')];

    const rows = await Promise.all(projects.map((project) => store.claim(SANDBOX, project, ORG, ADA)));

    expect(rows.map((row) => row!.port).sort()).toEqual([4702, 4703, 4704, 4705]);
    expect(new Set(rows.map((row) => row!.id)).size).toBe(4);
    const same = await Promise.all([store.claim(SANDBOX, projects[0], ORG, ADA), store.claim(SANDBOX, projects[0], ORG, ADA)]);
    expect(same[0]!.id).toBe(same[1]!.id);
    expect(await store.list(SANDBOX)).toHaveLength(4);
  });

  it('refuses a claim when every port is taken', async () => {
    const { db, store } = await open();
    await db.query(`insert into public.team_projects (org_id, name) select $1, 'extra-' || n from generate_series(1, 100) as n`, [ORG]);
    await db.query(`
      with picked as (
        select id, row_number() over (order by name) as n
        from public.team_projects
        where name like 'extra-%'
      )
      insert into public.cloud_machine_projects (sandbox_id, project_id, org_id, port, created_by)
      select $1, id, $2, 4701 + n, $3 from picked where n <= 98
    `, [SANDBOX, ORG, ADA]);
    const { rows } = await db.query<{ id: string }>(`select id from public.team_projects where name like 'extra-%' and id not in (select project_id from public.cloud_machine_projects) limit 1`);

    expect(await store.claim(SANDBOX, rows[0].id, ORG, ADA)).toBeNull();
  });

  it('moves only a row still in the expected state', async () => {
    const { db, store } = await open();
    const row = (await store.claim(SANDBOX, await addProject(db, 'shop'), ORG, ADA))!;

    const moved = await store.move(row.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: STARTED_MS, appDir: '/vercel/projects/shop' });

    expect(moved).toMatchObject({ state: SandboxState.Running, startedAtMs: STARTED_MS, appDir: '/vercel/projects/shop' });
    expect(await store.move(row.id, SandboxState.Creating, { state: SandboxState.Failed })).toBeNull();
    expect(await store.find(SANDBOX, row.projectId)).toMatchObject({ state: SandboxState.Running });
  });
});
