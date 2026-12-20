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

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET as list } from './+server';
import { DELETE as revoke, PATCH as change } from './[id]/+server';

const ORG = 'org-1';
const HID = 'abcdefghij';

const seed = (): FakeDb =>
  fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: 'owner', role: 'owner' },
      { org_id: ORG, user_id: 'admin', role: 'admin' },
      { org_id: ORG, user_id: 'ada', role: 'developer' }
    ],
    profiles: [{ id: 'owner', name: 'Owen', email: 'o@x.test' }],
    hosts: [{ id: HID, org_id: ORG, owner_user_id: 'owner', name: 'Mac', kind: 'own', shared: true, revoked_at: null, last_seen_at: null }],
    host_members: []
  });

const as = (userId: string, db: FakeDb) => void (mocks.call = { supabase: db, user: { id: userId }, orgId: ORG });
const get = () => list({ request: new Request('https://x.test') } as never);
const del = () => revoke({ request: new Request('https://x.test', { method: 'DELETE' }), params: { id: HID } } as never);

beforeEach(() => {
  mocks.call = null;
  mocks.relayed = [];
  mocks.env.RELAY_SIGNING_SECRET = 'relay-secret';
});

describe('/api/v1/me/hosts', () => {
  it('needs a signed-in caller', async () => {
    expect((await get()).status).toBe(401);
  });

  it('lists the hosts of the org to any member', async () => {
    as('ada', seed());

    const body = await (await get()).json();

    expect(body.hosts ?? body.machines).toMatchObject([{ id: HID, name: 'Mac', canManage: false }]);
  });

  it('lets the owner revoke, which flips revoked_at and closes the relay room', async () => {
    const db = seed();
    as('owner', db);

    expect((await del()).status).toBe(200);
    expect(db.tables.hosts[0].revoked_at).toBeTruthy();
    expect(mocks.relayed).toHaveLength(1);
  });

  it('lets only the owner switch team sharing off', async () => {
    const patch = (body: unknown) => change({ request: new Request('https://x.test', { method: 'PATCH', body: JSON.stringify(body) }), params: { id: HID } } as never);
    const db = seed();

    as('admin', db);
    expect((await patch({ shared: false })).status).toBe(403);

    as('owner', db);
    expect((await patch({ shared: false })).status).toBe(200);
    expect(db.tables.hosts[0].shared).toBe(false);
  });

  it('lets an admin revoke a host they do not own, and turns a developer away', async () => {
    as('ada', seed());
    expect((await del()).status).toBe(403);

    const db = seed();
    as('admin', db);
    expect((await del()).status).toBe(200);
    expect(db.tables.hosts[0].revoked_at).toBeTruthy();
  });
});
