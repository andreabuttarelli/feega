import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';
import { emptySaved, type SavedWork } from './autosave';
import { supabaseSaved } from './saved-db';

const MIGRATIONS = ['20261222140000_cloud_saved_work.sql', '20261222150000_cloud_saved_work_alert.sql', '20261222160000_cloud_saved_work_copy_state.sql', '20261222170000_cloud_saved_work_warned.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const NOW = Date.UTC(2026, 11, 22);

const STUBS = `
  create schema auth;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table public.orgs (id uuid primary key);
  create table public.team_projects (id uuid primary key, org_id uuid, repo text);
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select id from public.orgs $$;
  insert into public.orgs values ('${ORG}');
  insert into public.team_projects values ('${PROJECT}', '${ORG}', 'acme/site');
`;

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
});

async function rowSentBy(saved: SavedWork): Promise<Record<string, unknown>> {
  let sent: Record<string, unknown> = {};
  const capture = { from: () => ({ upsert: async (row: Record<string, unknown>) => ((sent = row), { error: null }) }) } as unknown as SupabaseClient;
  await supabaseSaved(capture).put(PROJECT, saved);

  return sent;
}

async function insert(row: Record<string, unknown>) {
  const columns = Object.keys(row);
  await db.query(`insert into public.cloud_saved_work (${columns.join(', ')}) values (${columns.map((_, index) => `$${index + 1}`).join(', ')})`, columns.map((column) => (typeof row[column] === 'object' && row[column] !== null ? JSON.stringify(row[column]) : row[column])));
}

const full = (): SavedWork => ({
  ...emptySaved(ORG, 'abc123', NOW),
  ref: 'refs/feega/autosave/site-33333333',
  lastSha: 'c0de0001',
  visible: { branch: 'feega/site-20261222-ab12', sha: 'c0de0002', pullUrl: null },
  copy: { path: `${ORG}/${PROJECT}/1.tgz`, expiresAtMs: NOW + 1000, downloadedAtMs: NOW, mailedAtMs: NOW, warnedAtMs: NOW },
  alertedAtMs: NOW
});

describe('the saved work table, in a real Postgres', () => {
  it('has every column the adapter writes, with types that accept its values', async () => {
    await insert(await rowSentBy(full()));

    const { rows } = await db.query<{ archive_path: string; archive_downloaded_at: Date }>('select archive_path, archive_downloaded_at from public.cloud_saved_work');
    expect(rows[0].archive_path).toBe(`${ORG}/${PROJECT}/1.tgz`);
    expect(rows[0].archive_downloaded_at.getTime()).toBe(NOW);
  });

  it('keeps the private bucket private', async () => {
    const { rows } = await db.query<{ public: boolean }>(`select public from storage.buckets where id = 'cloud-work-archives'`);

    expect(rows).toEqual([{ public: false }]);
  });

  it('refuses a visible branch that is not a feega branch', async () => {
    const row = await rowSentBy({ ...full(), visible: { branch: 'main', sha: 'c0de0002', pullUrl: null } });

    await expect(insert(row)).rejects.toThrow();
  });

  it('accepts a row written before the first commit exists', async () => {
    await expect(insert(await rowSentBy({ ...emptySaved(ORG, 'abc123', NOW), copy: { path: 'p', expiresAtMs: NOW } }))).resolves.toBeUndefined();
  });

  it('refuses an empty base commit, which is why nothing is recorded without one', async () => {
    await expect(insert(await rowSentBy(emptySaved(ORG, '', NOW)))).rejects.toThrow();
  });
});
