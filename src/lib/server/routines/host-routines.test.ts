import { beforeEach, describe, expect, it } from 'vitest';
import { HostAction, hostKeyPair, proofHeader, type HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { fakeDb, type FakeDb } from '../cloud/testing/fake-db';
import { claimEvents, registerHook } from './host-routines';
import { handleHook } from './hook-handler';
import { hookStoreOf } from './hook-db';
import { secretFor, signFeega } from './hook-signature';

const ID = 'abcdefghij';
const KEY = 'k'.repeat(32);
const NOW = Date.now();
const ORIGIN = 'https://oh.feega.app';

let keys: HostKeyPair;

const seed = (over: Record<string, unknown> = {}): FakeDb =>
  fakeDb({ hosts: [{ id: ID, org_id: 'org-1', owner_user_id: 'owner', name: 'Mac', public_key: keys.publicKey, paired_at: '2026-12-20T11:00:00Z', revoked_at: null, ...over }] }, { unique: { routine_events: ['hook_id', 'dedupe_key'], routine_hooks: ['host_id', 'routine_id'] } });

const proof = (action = HostAction.Routines) => proofHeader(keys.privateKey, ID, action, NOW);

const register = async (db: FakeDb, routine = 'weekly', rotate = false, header?: string) => registerHook({ db, key: KEY, origin: ORIGIN, now: () => NOW }, ID, header ?? (await proof()), { routine, rotate });

beforeEach(async () => {
  keys = await hostKeyPair();
});

describe('registering a routine hook', () => {
  it('gives the host an unguessable url and the secret that signs requests to it', async () => {
    const db = seed();

    const response = await register(db);
    const body = (await response.json()) as { url: string; secret: string };

    expect(response.status).toBe(200);
    expect(body.url).toMatch(/^https:\/\/oh\.feega\.app\/api\/v1\/routines\/hook\/hk_[A-Za-z0-9_-]{22}$/);
    expect(body.secret).toBe(secretFor(KEY, body.url.split('/').pop()!));
    expect(db.tables.routine_hooks[0]).toMatchObject({ host_id: ID, org_id: 'org-1', routine_id: 'weekly' });
  });

  it('gives the same url again, and a new one only when asked to rotate', async () => {
    const db = seed();
    const first = ((await (await register(db)).json()) as { url: string }).url;
    const again = ((await (await register(db)).json()) as { url: string }).url;
    const rotated = ((await (await register(db, 'weekly', true)).json()) as { url: string }).url;

    expect(again).toBe(first);
    expect(rotated).not.toBe(first);
    expect(db.tables.routine_hooks).toHaveLength(1);
  });

  it('refuses a request not signed by the host key, a revoked host and a bad routine id', async () => {
    const stranger = await hostKeyPair();
    const forged = await proofHeader(stranger.privateKey, ID, HostAction.Routines, NOW);

    expect((await register(seed(), 'weekly', false, forged)).status).toBe(401);
    expect((await register(seed(), 'weekly', false, await proof(HostAction.Token))).status).toBe(401);
    expect((await register(seed({ revoked_at: '2026-12-01T00:00:00Z' }))).status).toBe(410);
    expect((await register(seed(), '../etc')).status).toBe(400);
  });
});

describe('delivering queued events to the host', () => {
  async function hooked() {
    const db = seed();
    const { url } = (await (await register(db)).json()) as { url: string };
    const hookId = url.split('/').pop()!;
    const send = async (body: string) => {
      const seconds = String(Math.floor(NOW / 1000));

      return handleHook(new Request(url, { method: 'POST', body, headers: { 'x-feega-timestamp': seconds, 'x-feega-signature': signFeega(secretFor(KEY, hookId), seconds, body) } }), hookId, { store: hookStoreOf(db), key: KEY, now: () => NOW });
    };

    return { db, send };
  }

  it('holds an event while the host is offline and hands it over, once, when it connects', async () => {
    const { db, send } = await hooked();
    await send('{"n":1}');
    await send('{"n":2}');

    const first = (await (await claimEvents({ db, now: () => NOW }, ID, await proof())).json()) as { events: { routine: string; kind: string; payload: { n: number } }[] };
    const second = (await (await claimEvents({ db, now: () => NOW }, ID, await proof())).json()) as { events: unknown[] };

    expect(first.events.map((event) => [event.routine, event.kind, event.payload.n])).toEqual([['weekly', 'webhook', 1], ['weekly', 'webhook', 2]]);
    expect(second.events).toEqual([]);
    expect(db.tables.routine_events.every((row) => row.delivered_at)).toBe(true);
  });

  it('never hands one host the events of another', async () => {
    const { db, send } = await hooked();
    await send('{}');
    const other = fakeDb({ hosts: db.tables.hosts, routine_events: db.tables.routine_events.map((row) => ({ ...row, host_id: 'zzzzzzzzzz' })) });

    const claimed = (await (await claimEvents({ db: other, now: () => NOW }, ID, await proof())).json()) as { events: unknown[] };

    expect(claimed.events).toEqual([]);
  });

  it('refuses a caller that cannot prove it is the host', async () => {
    const { db } = await hooked();

    expect((await claimEvents({ db, now: () => NOW }, ID, 'nope')).status).toBe(401);
  });
});
