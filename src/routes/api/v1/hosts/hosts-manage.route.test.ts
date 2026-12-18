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
import { DELETE as revoke } from './[id]/+server';
import { DELETE as removeMember, POST as setRole } from './[id]/members/[userId]/+server';

const ORG = 'org-1';
const HID = 'abcdefghij';

const seed = (): FakeDb =>
  fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: 'owner', role: 'owner' },
      { org_id: ORG, user_id: 'admin', role: 'admin' },
      { org_id: ORG, user_id: 'ada', role: 'developer' },
      { org_id: ORG, user_id: 'bo', role: 'developer' }
    ],
    hosts: [{ id: HID, org_id: ORG, owner_user_id: 'owner', name: 'Mac', kind: 'own', shared: true, revoked_at: null }],
    host_members: [{ host_id: HID, org_id: ORG, user_id: 'bo', role: 'editor', removed_at: null }]
  });

const as = (userId: string, db: FakeDb) => void (mocks.call = { supabase: db, user: { id: userId }, orgId: ORG });

const post = (userId: string, body: unknown) => setRole({ request: new Request('https://x.test', { method: 'POST', body: JSON.stringify(body) }), params: { id: HID, userId } } as never);
const drop = (userId: string) => removeMember({ request: new Request('https://x.test', { method: 'DELETE' }), params: { id: HID, userId } } as never);
const revokeIt = () => revoke({ request: new Request('https://x.test', { method: 'DELETE' }), params: { id: HID } } as never);

beforeEach(() => {
  mocks.call = null;
  mocks.relayed = [];
});

describe('changing a member on a host', () => {
  it('lets the owner lower a member to viewer, live', async () => {
    const db = seed();
    as('owner', db);

    expect((await post('bo', { role: 'viewer' })).status).toBe(200);

    expect(db.tables.host_members[0]).toMatchObject({ role: 'viewer', removed_at: null });
    expect(mocks.relayed).toContainEqual({ op: 'role', userId: 'bo', role: 'viewer' });
  });

  it('lets an org admin who does not own the host do the same', async () => {
    as('admin', seed());

    expect((await post('bo', { role: 'viewer' })).status).toBe(200);
  });

  it('refuses a developer who is not the owner', async () => {
    const db = seed();
    as('ada', db);

    expect((await post('bo', { role: 'viewer' })).status).toBe(403);
    expect(mocks.relayed).toEqual([]);
  });

  it('refuses a role that is not viewer or editor', async () => {
    as('owner', seed());

    expect((await post('bo', { role: 'owner' })).status).toBe(400);
  });

  it('refuses a target who is not in the org', async () => {
    as('owner', seed());

    expect((await post('mallory', { role: 'editor' })).status).toBe(404);
  });

  it('removes a member and kicks them live', async () => {
    const db = seed();
    as('owner', db);

    expect((await drop('bo')).status).toBe(200);

    expect(db.tables.host_members[0].removed_at).toBeTruthy();
    expect(mocks.relayed).toContainEqual({ op: 'kick', userId: 'bo' });
  });

  it('never removes the owner of the host', async () => {
    as('admin', seed());

    expect((await drop('owner')).status).toBe(400);
  });
});

describe('revoking a host', () => {
  it('lets the owner revoke and closes the room', async () => {
    const db = seed();
    as('owner', db);

    expect((await revokeIt()).status).toBe(200);

    expect(db.tables.hosts[0].revoked_at).toBeTruthy();
    expect(mocks.relayed).toEqual([{ op: 'revoke' }]);
  });

  it('refuses a plain member', async () => {
    const db = seed();
    as('ada', db);

    expect((await revokeIt()).status).toBe(403);
    expect(db.tables.hosts[0].revoked_at).toBeNull();
  });
});
