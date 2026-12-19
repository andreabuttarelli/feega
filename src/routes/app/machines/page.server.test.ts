import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ memberships: [] as unknown[], env: {} as Record<string, string | undefined>, relayed: [] as unknown[] }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/repos/orgs', async (importOriginal) => ({ ...(await importOriginal<object>()), listMemberships: async () => mocks.memberships }));
vi.mock('$lib/server/cloud/relay-admin', () => ({
  commandRelay: async (_host: unknown, command: unknown) => (mocks.relayed.push(command), true)
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { actions, load } from './+page.server';

const ORG = 'org-1';
const HID = 'abcdefghij';

const seed = (): FakeDb =>
  fakeDb({
    profiles: [
      { id: 'owner', name: 'Owen', email: 'o@x.test' },
      { id: 'bo', name: 'Bo', email: 'b@x.test' }
    ],
    hosts: [{ id: HID, org_id: ORG, owner_user_id: 'owner', name: 'Mac', kind: 'own', shared: true, revoked_at: null, last_seen_at: null }],
    host_members: [{ host_id: HID, org_id: ORG, user_id: 'bo', role: 'editor', removed_at: null }]
  });

const member = (role: string) => ({ org: { id: ORG, name: 'Acme', slug: 'acme' }, role });

function event(userId: string, db: FakeDb | null, form?: Record<string, string>) {
  const body = new FormData();
  Object.entries(form ?? {}).forEach(([key, value]) => body.set(key, value));

  return {
    locals: { safeGetSession: async () => (db ? { session: {}, user: { id: userId } } : { session: null, user: null }), db: async () => db },
    cookies: { get: () => ORG },
    request: { formData: async () => body }
  } as never;
}

type Out = { machines: { name: string; canManage: boolean }[]; org: { name: string } };
type Done = { status?: number; data?: { error?: string } } | { done: string };

const loaded = (userId: string, db: FakeDb | null) => (load as unknown as (e: unknown) => Promise<Out>)(event(userId, db));
const act = (name: 'rename' | 'removeMember' | 'revoke', userId: string, db: FakeDb, form: Record<string, string>) => (actions[name] as unknown as (e: unknown) => Promise<Done>)(event(userId, db, { id: HID, ...form }));

beforeEach(() => {
  mocks.memberships = [member('developer')];
  mocks.relayed = [];
});

describe('/app/machines load', () => {
  it('sends a signed-out visitor to login', async () => {
    await expect(loaded('x', null)).rejects.toMatchObject({ status: 303, location: '/login' });
  });

  it('reads the machines of the current team from the database', async () => {
    const data = await loaded('owner', seed());

    expect(data.org.name).toBe('Acme');
    expect(data.machines).toMatchObject([{ name: 'Mac', canManage: true, people: [{ userId: 'bo', role: 'editor' }] }]);
  });
});

describe('/app/machines actions', () => {
  it('renames a machine the user owns', async () => {
    const db = seed();

    expect(await act('rename', 'owner', db, { name: 'Studio Mac' })).toEqual({ done: 'rename' });

    expect(db.tables.hosts[0].name).toBe('Studio Mac');
  });

  it('refuses a rename by someone who neither owns it nor administers the team', async () => {
    const db = seed();

    expect(await act('rename', 'bo', db, { name: 'Mine' })).toMatchObject({ status: 403, data: { error: 'not_allowed' } });
    expect(db.tables.hosts[0].name).toBe('Mac');
  });

  it('removes a member and kicks them live', async () => {
    const db = seed();

    expect(await act('removeMember', 'owner', db, { userId: 'bo' })).toEqual({ done: 'removeMember' });

    expect(db.tables.host_members[0].removed_at).toBeTruthy();
    expect(mocks.relayed).toContainEqual({ op: 'kick', userId: 'bo' });
  });

  it('never removes the owner of the machine', async () => {
    mocks.memberships = [member('admin')];

    expect(await act('removeMember', 'admin', seed(), { userId: 'owner' })).toMatchObject({ status: 400, data: { error: 'cannot_remove_owner' } });
  });

  it('lets an admin revoke a machine and closes the room', async () => {
    mocks.memberships = [member('admin')];
    const db = seed();

    expect(await act('revoke', 'admin', db, {})).toEqual({ done: 'revoke' });

    expect(db.tables.hosts[0].revoked_at).toBeTruthy();
    expect(mocks.relayed).toEqual([{ op: 'revoke' }]);
  });

  it('refuses a revoke by a plain member', async () => {
    const db = seed();

    expect(await act('revoke', 'bo', db, {})).toMatchObject({ status: 403 });
    expect(db.tables.hosts[0].revoked_at).toBeNull();
  });
});
