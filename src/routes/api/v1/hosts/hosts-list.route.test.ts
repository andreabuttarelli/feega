import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));
vi.mock('$lib/server/cloud/relay-admin', () => ({ commandRelay: async () => true }));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET as list } from './+server';
import { PATCH as rename } from './[id]/+server';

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
const get = () => list({ request: new Request('https://x.test/api/v1/hosts') } as never);
const patch = (body: unknown) => rename({ request: new Request('https://x.test', { method: 'PATCH', body: JSON.stringify(body) }), params: { id: HID } } as never);

beforeEach(() => {
  mocks.call = null;
});

describe('GET /api/v1/hosts', () => {
  it('refuses a call without a session', async () => {
    expect((await get()).status).toBe(401);
  });

  it('lists the machines of the team with what the caller may do', async () => {
    as('ada', seed());

    const response = await get();
    const { machines } = await response.json();

    expect(response.status).toBe(200);
    expect(machines).toMatchObject([{ id: HID, name: 'Mac', kind: 'own', online: false, canManage: false, owner: { userId: 'owner', name: 'Owen' } }]);
  });
});

describe('PATCH /api/v1/hosts/:id', () => {
  it('lets the owner rename the machine', async () => {
    const db = seed();
    as('owner', db);

    expect((await patch({ name: '  Studio Mac  ' })).status).toBe(200);

    expect(db.tables.hosts[0].name).toBe('Studio Mac');
  });

  it('lets an admin who does not own it rename it', async () => {
    as('admin', seed());

    expect((await patch({ name: 'Renamed' })).status).toBe(200);
  });

  it('refuses a developer who is not the owner', async () => {
    const db = seed();
    as('ada', db);

    expect((await patch({ name: 'Mine now' })).status).toBe(403);
    expect(db.tables.hosts[0].name).toBe('Mac');
  });

  it.each([[''], ['   '], ['x'.repeat(201)], [42]])('refuses the name %j', async (name) => {
    const db = seed();
    as('owner', db);

    expect((await patch({ name })).status).toBe(400);
    expect(db.tables.hosts[0].name).toBe('Mac');
  });
});
