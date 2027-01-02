import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/team/page', () => ({
  signedInUser: async () => ({ db: mocks.db, user: { id: 'owner-1' } }),
  currentTeam: async () => ({ membership: { org: { id: 'org-1' }, role: 'owner' }, memberships: [] })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { runOpenAction } from './machines-page';

const HID = 'abcdefghij';
const SECRET = 'relay-secret';

const seed = (over: Record<string, unknown> = {}): FakeDb =>
  fakeDb({
    hosts: [{ id: HID, org_id: 'org-1', owner_user_id: 'owner-1', name: 'Studio Mac', kind: 'own', shared: false, revoked_at: null, paired_at: 'then', remote_enabled: true, last_seen_at: new Date().toISOString(), public_key: 'KEY123', ...over }],
    host_members: [],
    profiles: [{ id: 'owner-1', name: 'Ada', email: 'ada@x.test' }],
    mobile_session_codes: []
  });

const action = (db: FakeDb) => {
  mocks.db = db;
  const form = new FormData();
  form.set('id', HID);

  return runOpenAction({ request: { formData: async () => form }, url: new URL('https://oh.feega.app/app/hosts'), cookies: { get: () => null } } as never);
};

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
});

afterEach(() => vi.unstubAllGlobals());

describe('the Open action of a computer row', () => {
  it('redirects to the one-time address of the editor', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 200 }));

    await expect(action(seed())).rejects.toMatchObject({ status: 303, location: expect.stringMatching(/^\/mobile\/enter\?code=/) });
  });

  it('refuses a computer whose remote access is off', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 200 }));

    expect(await action(seed({ remote_enabled: false }))).toMatchObject({ status: 403, data: { error: 'remote_off' } });
  });

  it('says to click the phone icon on the other computer when its editor is not open to this account yet', async () => {
    const db = seed();
    vi.stubGlobal('fetch', async () => new Response('on your computer, click the phone icon to open it from here', { status: 502 }));

    expect(await action(db)).toMatchObject({ status: 403, data: { error: 'editor_not_allowed' } });
    expect(db.tables.mobile_session_codes).toEqual([]);
  });
});
