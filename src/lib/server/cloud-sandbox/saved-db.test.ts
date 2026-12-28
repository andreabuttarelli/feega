import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { freshAutosave, type SavedWork } from './autosave';
import { Clashed } from './clash';
import { supabaseSaved } from './saved-db';

const saved = (over: Partial<SavedWork> = {}): SavedWork => ({
  orgId: 'org-1',
  baseSha: 'abc123',
  autosave: freshAutosave('tree0', 1000),
  ref: 'refs/feega/autosave/shop-p1',
  lastSha: 'c1',
  held: [{ path: '.env', reason: 'env-file' as never }],
  clashes: [],
  lastError: null,
  visible: { branch: 'feega/shop-20261222-ab12', sha: 'c1', pullUrl: null },
  copy: { path: 'org-1/p1/1.tgz', expiresAtMs: 5_000, downloadedAtMs: 3_000, mailedAtMs: 4_000, warnedAtMs: 4_500 },
  alertedAtMs: 2_000,
  ...over
});

const storeOver = (db = fakeDb({}, { unique: { cloud_saved_work: ['project_id'] } })) => ({ db, store: supabaseSaved(db as unknown as SupabaseClient) });

describe('saved work in the database', () => {
  it('keeps what was saved and gives it back', async () => {
    const { store } = storeOver();
    await store.put('p1', saved());

    expect(await store.get('p1')).toEqual(saved());
  });

  it('keeps the clashes of a reopen next to the autosave state', async () => {
    const { store } = storeOver();
    const clashes = [{ path: 'a.txt', copy: 'a.from-github.txt', what: Clashed.BothChanged }];
    await store.put('p1', saved({ clashes }));

    expect((await store.get('p1'))?.clashes).toEqual(clashes);
    expect((await store.get('p1'))?.autosave).toEqual(saved().autosave);
  });

  it('remembers that an idle machine was already kept', async () => {
    const { store } = storeOver();
    await store.put('p1', saved({ keptIdleAtMs: 7_000 }));

    expect((await store.get('p1'))?.keptIdleAtMs).toBe(7_000);
  });

  it('remembers which old disks were read in full', async () => {
    const { store } = storeOver();
    await store.put('p1', saved({ taken: ['fs-a'] }));

    expect((await store.get('p1'))?.taken).toEqual(['fs-a']);
  });

  it('replaces the row of the same project on the next save', async () => {
    const { store } = storeOver();
    await store.put('p1', saved());
    await store.put('p1', saved({ lastSha: 'c2' }));

    expect((await store.get('p1'))?.lastSha).toBe('c2');
  });

  it('knows nothing about a project that never saved', async () => {
    expect(await storeOver().store.get('other')).toBeNull();
  });

  it('behaves as if nothing was saved while the table is not in the database', async () => {
    const missing = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42P01' } }) }) }), upsert: async () => ({ error: { code: '42P01' } }) }) } as unknown as SupabaseClient;
    const store = supabaseSaved(missing);

    expect(await store.get('p1')).toBeNull();
    await expect(store.put('p1', saved())).resolves.toBe(true);
  });

  it('raises any other database error', async () => {
    const broken = { from: () => ({ upsert: async () => ({ error: { code: '23505' } }) }) } as unknown as SupabaseClient;

    await expect(supabaseSaved(broken).put('p1', saved())).rejects.toThrow('saved work not kept');
  });

  it('lists every project that saved, with its repository', async () => {
    const db = fakeDb({ team_projects: [{ id: 'p1', repo: 'acme/site' }, { id: 'p2', repo: null }] }, { unique: { cloud_saved_work: ['project_id'] } });
    const store = supabaseSaved(db as unknown as SupabaseClient);
    await store.put('p1', saved());
    await store.put('p2', saved());

    expect(await store.list()).toEqual([{ projectId: 'p1', repo: 'acme/site', saved: saved() }]);
  });
});
