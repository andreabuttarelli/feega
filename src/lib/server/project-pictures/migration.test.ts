import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATION = readFileSync(join(process.cwd(), 'supabase/migrations/20261227100000_project_pictures.sql'), 'utf8');
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const PROJECT = '44444444-4444-4444-8444-444444444444';
const OWNER = '33333333-3333-4333-8333-333333333333';
const VIEWER = '55555555-5555-4555-8555-555555555555';
const OUTSIDER = '66666666-6666-4666-8666-666666666666';
const OBJECT = `${ORG}/${PROJECT}.webp`;

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table public.orgs (id uuid primary key);
  create table public.orgs_members (org_id uuid not null, user_id uuid not null, role text not null);
  create function public.auth_org_ids() returns setof uuid language sql stable security definer as $$ select org_id from public.orgs_members where user_id = auth.uid() $$;
  grant execute on function public.auth_org_ids() to authenticated;
  create table public.team_projects (id uuid primary key, org_id uuid not null references public.orgs (id) on delete cascade, name text not null);
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create function storage.protect_delete() returns trigger language plpgsql as $$
  begin
    if coalesce(current_setting('storage.allow_delete_query', true), 'false') <> 'true' then
      raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.' using errcode = '42501';
    end if;
    return null;
  end $$;
  create trigger protect_objects_delete before delete on storage.objects for each statement execute function storage.protect_delete();
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage, public to authenticated;
  grant select, insert, update on storage.objects to authenticated;
  grant execute on function auth.uid() to authenticated;
  insert into public.orgs values ('${ORG}'), ('${OTHER_ORG}');
  insert into public.orgs_members values ('${ORG}', '${OWNER}', 'owner'), ('${ORG}', '${VIEWER}', 'viewer'), ('${OTHER_ORG}', '${OUTSIDER}', 'owner');
  insert into public.team_projects values ('${PROJECT}', '${ORG}', 'landing');
`;

let db: PGlite;

const as = async (user: string, sql: string) => {
  await db.exec(`set role authenticated; set test.uid = '${user}'`);
  try {
    return await db.query(sql);
  } finally {
    await db.exec('reset role');
  }
};

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(MIGRATION);
  await db.exec(`insert into storage.objects (bucket_id, name) values ('project-pictures', '${OBJECT}')`);
});

describe('project pictures migration', () => {
  it('can be applied again without error', async () => {
    await expect(db.exec(MIGRATION)).resolves.not.toThrow();
  });

  it('makes a private bucket that takes only small JPEG or WebP files', async () => {
    const { rows } = await db.query<{ public: boolean; file_size_limit: number; allowed_mime_types: string[] }>(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'project-pictures'`);

    expect(rows[0]).toEqual({ public: false, file_size_limit: 153600, allowed_mime_types: ['image/jpeg', 'image/webp'] });
  });

  it('starts with the picture on for every project', async () => {
    const { rows } = await db.query<{ picture_off: boolean }>('select picture_off from public.team_projects');

    expect(rows[0].picture_off).toBe(false);
  });

  it('lets a team member read the picture', async () => {
    const { rows } = await as(VIEWER, `select name from storage.objects where bucket_id = 'project-pictures'`);

    expect(rows).toHaveLength(1);
  });

  it('hides the picture from another team', async () => {
    const { rows } = await as(OUTSIDER, `select name from storage.objects where bucket_id = 'project-pictures'`);

    expect(rows).toHaveLength(0);
  });

  it('lets an owner write a picture in their team', async () => {
    await expect(as(OWNER, `insert into storage.objects (bucket_id, name) values ('project-pictures', '${ORG}/new.webp')`)).resolves.toBeDefined();
  });

  it('refuses a viewer who writes', async () => {
    await expect(as(VIEWER, `insert into storage.objects (bucket_id, name) values ('project-pictures', '${ORG}/new.webp')`)).rejects.toThrow();
  });

  it('refuses a write into another team folder', async () => {
    await expect(as(OWNER, `insert into storage.objects (bucket_id, name) values ('project-pictures', '${OTHER_ORG}/new.webp')`)).rejects.toThrow();
  });

  it('lets a project be deleted while storage protects its objects', async () => {
    await expect(db.exec(`delete from public.team_projects where id = '${PROJECT}'`)).resolves.not.toThrow();
  });

  it('lets a team be deleted while storage protects its objects', async () => {
    await expect(db.exec(`delete from public.orgs where id = '${ORG}'`)).resolves.not.toThrow();
  });
});
