import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, env: {} as Record<string, string | undefined>, relayed: [] as unknown[] }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));
vi.mock('$lib/server/cloud/relay-admin', () => ({
  commandRelay: async (_host: unknown, command: unknown) => (mocks.relayed.push(command), true)
}));

import { HostAction, hostKeyPair, proofHeader, PROOF_HEADER, type HostKeyPair } from '../../../../../../../packages/share-protocol/src/host-proof';
import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { hostTokenHandler } from '$lib/server/cloud/host-link-db';
import { Audience, TokenCheck, verifyToken } from '$lib/server/cloud/token';
import { POST as start } from './+server';
import { POST as confirm } from './confirm/+server';
import { DELETE as revoke, PATCH as change } from '../[id]/+server';
import { POST as attach } from '../../../hosts/[id]/attach/+server';

const ORG = 'org-1';
const SECRET = 'relay-secret';

let db: FakeDb;
let keys: HostKeyPair;

const as = (userId: string) => void (mocks.call = { supabase: db, user: { id: userId }, orgId: ORG });
const post = (route: (event: never) => Response | Promise<Response>, body: unknown, params: Record<string, string> = {}) => route({ request: new Request('https://x.test', { method: 'POST', body: JSON.stringify(body) }), params } as never);
const patch = (id: string, body: unknown) => change({ request: new Request('https://x.test', { method: 'PATCH', body: JSON.stringify(body) }), params: { id } } as never);

async function pair(remote: boolean) {
  as('ada');
  const started = await (await post(start, { name: 'Studio Mac', publicKey: keys.publicKey, platform: 'darwin', version: '0.9.0' })).json();
  const confirmed = await post(confirm, { code: started.code, remote });

  return { id: started.id as string, status: confirmed.status };
}

const link = async (id: string, action = HostAction.Token) => hostTokenHandler(new Request('https://x.test', { method: 'POST', body: '{}', headers: { [PROOF_HEADER]: await proofHeader(keys.privateKey, id, action, Date.now()) } }), id, () => db);

beforeEach(async () => {
  keys = await hostKeyPair();
  mocks.call = null;
  mocks.relayed = [];
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
  db = fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: 'ada', role: 'owner' },
      { org_id: ORG, user_id: 'bo', role: 'developer' },
      { org_id: ORG, user_id: 'vi', role: 'viewer' }
    ],
    profiles: [{ id: 'ada', name: 'Ada', email: 'a@x.test' }],
    hosts: [],
    host_members: []
  });
});

describe('pairing a host from the terminal to the account', () => {
  it('turns away a caller who is not signed in and an org viewer', async () => {
    expect((await post(start, {})).status).toBe(401);

    as('vi');
    expect((await post(start, { name: 'x', publicKey: keys.publicKey })).status).toBe(403);
  });

  it('waits for the owner to confirm the code, then hands out a token that opens the room', async () => {
    as('ada');
    const started = await (await post(start, { name: 'Studio Mac', publicKey: keys.publicKey, platform: 'darwin', version: '0.9.0' })).json();

    const waiting = await link(started.id);
    expect(waiting.status).toBe(202);

    expect((await post(confirm, { code: started.code, remote: true })).status).toBe(200);

    const granted = await link(started.id);
    const body = await granted.json();
    const verdict = await verifyToken(body.token, SECRET);

    expect(granted.status).toBe(200);
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: started.id, role: 'host', sub: 'ada', org: ORG, aud: Audience.Host } });
    expect(db.tables.hosts[0]).toMatchObject({ last_seen_at: expect.any(String), version: '0.9.0' });
  });

  it('keeps remote access off when the owner confirms without enabling it', async () => {
    const { id } = await pair(false);

    expect((await link(id)).status).toBe(403);
    expect(await (await link(id)).json()).toEqual({ error: 'remote_off' });

    as('ada');
    expect((await attach({ request: new Request('https://x.test', { method: 'POST' }), params: { id } } as never)).status).toBe(403);

    expect((await patch(id, { remote: true })).status).toBe(200);
    expect((await link(id)).status).toBe(200);
  });

  it('lets only the owner of the host turn remote access on or off', async () => {
    const { id } = await pair(true);

    as('bo');
    expect((await patch(id, { remote: false })).status).toBe(403);
    expect(db.tables.hosts[0].remote_enabled).toBe(true);
  });

  it('lets nobody else confirm a code', async () => {
    as('ada');
    const started = await (await post(start, { name: 'Mac', publicKey: keys.publicKey })).json();

    as('bo');
    expect((await post(confirm, { code: started.code, remote: true })).status).toBe(404);
  });

  it('closes the door on revoke: no more tokens and the relay room is shut', async () => {
    const { id } = await pair(true);

    as('ada');
    expect((await revoke({ request: new Request('https://x.test', { method: 'DELETE' }), params: { id } } as never)).status).toBe(200);

    expect((await link(id)).status).toBe(410);
    expect(mocks.relayed).toEqual([{ op: 'revoke' }]);
  });

  it('refuses a token request signed by another key', async () => {
    const { id } = await pair(true);
    const stranger = await hostKeyPair();
    const forged = new Request('https://x.test', { method: 'POST', body: '{}', headers: { [PROOF_HEADER]: await proofHeader(stranger.privateKey, id, HostAction.Token, Date.now()) } });

    expect((await hostTokenHandler(forged, id, () => db)).status).toBe(401);
  });
});
