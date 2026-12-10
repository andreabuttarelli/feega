import { Subject } from './anomaly';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { NotReady, sandboxStore, type NewSandbox } from './ledger-db';

const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'], cloud_sandbox_flags: ['subject_kind', 'subject_id', 'resolved_at'] };
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);

const fresh = (over: Partial<NewSandbox> = {}): NewSandbox => ({
  orgId: 'org-1',
  projectId: 'proj-1',
  providerName: 'fs-abc',
  region: 'fra1',
  repo: 'acme/shop',
  shareSessionId: 'sid1',
  hostVersion: '0.5.9',
  createdBy: 'ada',
  baseSha: 'abc',
  ...over
});

const setup = () => {
  const db = fakeDb({}, { unique: UNIQUE });

  return { db, store: sandboxStore(db) };
};

const base = { stoppedAtMs: null, stopReason: null, durationMs: null, activeCpuMs: null, ingressBytes: null, egressBytes: null, costMicros: 5, costIsWorstCase: true, reconciledAtMs: null };

async function twoUsers() {
  const { store } = setup();
  const ada = (await store.insert(fresh(), NOW))!;
  const bo = (await store.insert(fresh({ projectId: 'proj-2', providerName: 'fs-def', createdBy: 'bo' }), NOW))!;
  await store.book({ ...base, providerSessionId: 'a', sandboxId: ada.id, orgId: 'org-1', projectId: 'proj-1', startedAtMs: NOW });
  await store.book({ ...base, providerSessionId: 'b', sandboxId: bo.id, orgId: 'org-1', projectId: 'proj-2', startedAtMs: NOW });

  return store;
}

describe('what the abuse rules read from the ledger', () => {
  it('lists the sessions of the sandboxes one user opened', async () => {
    const store = await twoUsers();

    expect((await store.userSessionsSince('ada', NOW - 1000)).map((one) => one.providerSessionId)).toEqual(['a']);
    expect(await store.userSessionsSince('nobody', NOW - 1000)).toEqual([]);
  });

  it('lists every session with who opened it', async () => {
    const store = await twoUsers();

    expect((await store.usageSince(NOW - 1000)).map((one) => [one.userId, one.orgId]).sort()).toEqual([
      ['ada', 'org-1'],
      ['bo', 'org-1']
    ]);
  });

  it('lists the newest sandboxes first, up to a limit', async () => {
    const { store } = setup();
    await store.insert(fresh(), NOW);
    await store.insert(fresh({ projectId: 'proj-2', providerName: 'fs-def' }), NOW + 1000);
    await store.insert(fresh({ projectId: 'proj-3', providerName: 'fs-ghi' }), NOW + 2000);

    expect((await store.recent(2)).map((row) => row.projectId)).toEqual(['proj-3', 'proj-2']);
  });
});

describe('pausing by flag', () => {
  it('pauses a user or an org by an open flag, one flag per subject', async () => {
    const { store } = setup();

    expect(await store.pausedBy('ada', 'org-1')).toBe(false);
    expect(await store.flag(Subject.User, 'ada', 'user opens 21 > 20', NOW)).toBe(true);
    expect(await store.flag(Subject.User, 'ada', 'user hours 17 > 16', NOW)).toBe(false);
    expect(await store.pausedBy('ada', 'org-9')).toBe(true);
    expect(await store.pausedBy('bo', 'org-1')).toBe(false);
    expect(await store.flag(Subject.Org, 'org-1', 'org cost 7 > 6', NOW)).toBe(true);
    expect(await store.pausedBy('bo', 'org-1')).toBe(true);
  });

  it('lifts a pause when the flag is resolved, and remembers when', async () => {
    const { store } = setup();
    await store.flag(Subject.User, 'ada', 'user opens 21 > 20', NOW);
    const [open] = await store.flags();

    await store.resolve(open.id, 'boss', NOW + 5000);

    expect(await store.pausedBy('ada', 'org-1')).toBe(false);
    expect(await store.flags()).toEqual([]);
    expect(await store.resolvedSince(NOW)).toEqual({ 'user:ada': NOW + 5000 });
  });

  it('lets a subject be flagged again after the pause was lifted', async () => {
    const { store } = setup();
    await store.flag(Subject.User, 'ada', 'first', NOW);
    await store.resolve((await store.flags())[0].id, 'boss', NOW + 1);

    expect(await store.flag(Subject.User, 'ada', 'second', NOW + 2)).toBe(true);
  });
});

describe('before the flags migration is applied', () => {
  const withoutFlags = (db: SupabaseClient) =>
    ({
      from: (table: string) => {
        if (table !== 'cloud_sandbox_flags') {
          return db.from(table);
        }
        const builder: Record<string, unknown> = {};
        for (const name of ['select', 'eq', 'in', 'is', 'gte', 'order', 'limit', 'update', 'insert']) {
          builder[name] = () => builder;
        }
        builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: null, error: { code: 'PGRST205', message: 'no table' } });

        return builder;
      }
    }) as unknown as SupabaseClient;

  it('pauses nobody and lists no flags', async () => {
    const store = sandboxStore(withoutFlags(fakeDb({}, { unique: UNIQUE })));

    expect(await store.pausedBy('ada', 'org-1')).toBe(false);
    expect(await store.flags()).toEqual([]);
    expect(await store.resolvedSince(NOW)).toEqual({});
  });

  it('says NotReady when asked to flag', async () => {
    const store = sandboxStore(withoutFlags(fakeDb({}, { unique: UNIQUE })));

    await expect(store.flag(Subject.User, 'ada', 'x', NOW)).rejects.toBeInstanceOf(NotReady);
  });
});
