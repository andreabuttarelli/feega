import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: () => mocks.db }));

import { hostKeyPair, HostAction, PROOF_HEADER, proofHeader, type HostKeyPair } from '../../../../../../../packages/share-protocol/src/host-proof';
import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET as receipts } from '../../../push/receipts/+server';
import { POST } from './+server';

const HOST = 'abcdefghij';
const PHONE = 'ExponentPushToken[phone-1]';
const OTHER_PHONE = 'ExponentPushToken[other-1]';
const EXPO = 'https://expo.fake/push';

let keys: HostKeyPair;
let expoCalls: { url: string; body: unknown }[];
let expoAnswer: (url: string, body: unknown) => unknown;

const seed = (over: { revoked?: boolean } = {}): FakeDb =>
  fakeDb({
    hosts: [{ id: HOST, org_id: 'org-1', owner_user_id: 'owner', public_key: keys.publicKey, paired_at: '2026-12-01T00:00:00Z', revoked_at: over.revoked ? '2026-12-02T00:00:00Z' : null }],
    mobile_devices: [
      { id: 'd1', org_id: 'org-1', user_id: 'owner', platform: 'ios', token: PHONE, settings: {}, viewing_chat: null, viewing_until: null },
      { id: 'd2', org_id: 'org-1', user_id: 'someone-else', platform: 'ios', token: OTHER_PHONE, settings: {}, viewing_chat: null, viewing_until: null }
    ],
    mobile_push_sends: []
  });

const post = async (body: unknown, proof?: string) =>
  POST({ request: new Request('https://x.test', { method: 'POST', headers: { [PROOF_HEADER]: proof ?? (await proofHeader(keys.privateKey, HOST, HostAction.Push, Date.now())) }, body: JSON.stringify(body) }), params: { id: HOST } } as never);

const answer = { kind: 'answer', agent: 'Claude', chat: 'c1', title: 'Fix the header' };

beforeEach(async () => {
  keys = await hostKeyPair();
  mocks.env.EXPO_PUSH_URL = EXPO;
  expoCalls = [];
  expoAnswer = (_, body) => ({ data: (body as unknown[]).map((_, index) => ({ status: 'ok', id: `ticket-${index}` })) });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    expoCalls.push({ url, body });
    return new Response(JSON.stringify(expoAnswer(url, body)), { status: 200 });
  });
});

describe('POST /api/v1/hosts/[id]/push', () => {
  it('refuses a proof that was not signed by the host key', async () => {
    mocks.db = seed();
    const stranger = await hostKeyPair();

    const response = await post({ events: [answer] }, await proofHeader(stranger.privateKey, HOST, HostAction.Push, Date.now()));

    expect(response.status).toBe(401);
    expect(expoCalls).toEqual([]);
  });

  it('refuses a proof made for another action', async () => {
    mocks.db = seed();

    expect((await post({ events: [answer] }, await proofHeader(keys.privateKey, HOST, HostAction.Notify, Date.now()))).status).toBe(401);
  });

  it('refuses a revoked host', async () => {
    mocks.db = seed({ revoked: true });

    expect((await post({ events: [answer] })).status).toBe(410);
  });

  it('sends the owner a push through the fake Expo endpoint and records the ticket', async () => {
    const db = seed();
    mocks.db = db;

    const response = await post({ events: [{ ...answer, prompt: 'rm -rf the secret' }], to: OTHER_PHONE });

    expect(await response.json()).toEqual({ outcome: 'sent', devices: 1 });
    expect(expoCalls).toHaveLength(1);
    expect(expoCalls[0]!.url).toBe(`${EXPO}/send`);
    expect(expoCalls[0]!.body).toMatchObject([{ to: PHONE, title: 'Claude', body: 'Needs your answer in "Fix the header"', data: { link: 'feega-mobile://thread/c1' } }]);
    expect(JSON.stringify(expoCalls)).not.toContain('secret');
    expect(JSON.stringify(expoCalls)).not.toContain(OTHER_PHONE);
    expect(db.tables.mobile_push_sends).toMatchObject([{ user_id: 'owner', device_id: 'd1', ticket_id: 'ticket-0', kind: 'answer' }]);
  });

  it('drops a device Expo says is gone', async () => {
    const db = seed();
    mocks.db = db;
    expoAnswer = () => ({ data: [{ status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }] });

    await post({ events: [answer] });

    expect(db.tables.mobile_devices.map((row) => row.id)).toEqual(['d2']);
  });

  it('stays silent with a 503 while the tables do not exist', async () => {
    mocks.db = {
      from: (table: string) => (table === 'hosts' ? (seed() as FakeDb).from(table) : { select: () => ({ eq: () => ({ then: (resolve: (value: unknown) => unknown) => resolve({ data: null, error: { code: '42P01', message: 'missing' } }) }) }) })
    };

    const response = await post({ events: [answer] });

    expect(response.status).toBe(503);
    expect(expoCalls).toEqual([]);
  });
});

describe('GET /api/v1/push/receipts', () => {
  it('removes a device whose receipt says it is gone', async () => {
    const db = seed();
    db.tables.mobile_push_sends.push({ id: 's1', org_id: 'org-1', user_id: 'owner', device_id: 'd1', ticket_id: 'ticket-0', kind: 'answer', sent_at: new Date(Date.now() - 20 * 60 * 1000).toISOString(), checked_at: null });
    mocks.db = db;
    expoAnswer = () => ({ data: { 'ticket-0': { status: 'error', details: { error: 'DeviceNotRegistered' } } } });

    const response = await receipts({ request: new Request('https://x.test') } as never);

    expect(await response.json()).toEqual({ checked: 1, removed: 1 });
    expect(db.tables.mobile_devices.map((row) => row.id)).toEqual(['d2']);
    expect(db.tables.mobile_push_sends[0]!.checked_at).toBeTruthy();
  });
});
