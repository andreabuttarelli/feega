import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { HostAction, PROOF_HEADER, hostKeyPair, proofHeader } from '../../../../packages/share-protocol/src/host-proof';
import { fakeDb, type FakeDb } from './testing/fake-db';
import { hostTokenHandler } from './host-link-db';
import { listMachines } from './machines';

const ORG = 'org-1';
const HID = 'abcdefghij';
const OWNER = 'owner-1';
const PROJECTS = [
  { key: '0123456789abcdef', name: 'Shop', open: true },
  { key: 'fedcba9876543210', name: 'Blog', open: false }
];

const stored = (projects: unknown) => [{ host_id: HID, org_id: ORG, projects }];

const seed = (names: Record<string, unknown>[] = []): FakeDb =>
  fakeDb(
    {
      hosts: [{ id: HID, org_id: ORG, owner_user_id: OWNER, name: 'Studio', kind: 'own', shared: true, revoked_at: null, paired_at: 'then', remote_enabled: true, last_seen_at: null }],
      host_projects: names,
      host_members: [],
      profiles: [
        { id: OWNER, name: 'Owner', email: 'owner@x.test' },
        { id: 'dev', name: 'Dev', email: 'dev@x.test' }
      ]
    },
    { unique: { host_projects: ['host_id'] } }
  );

const withoutTable = (db: FakeDb, code: string): FakeDb => {
  const missing = { data: null, error: { code, message: 'no such table' } };
  const builder = { select: () => builder, in: () => builder, upsert: () => builder, then: (resolve: (value: unknown) => unknown) => Promise.resolve(missing).then(resolve) };

  return { ...db, from: (table: string) => (table === 'host_projects' ? builder : db.from(table)) } as unknown as FakeDb;
};

const ownerList = async (db: FakeDb, userId = OWNER) => (await listMachines(db, { orgId: ORG, userId, orgRole: userId === OWNER ? 'owner' : 'developer' }, new Date()))[0];

const tokenCall = async (db: FakeDb, projects: unknown) => {
  const keys = await hostKeyPair();
  const proof = await proofHeader(keys.privateKey, HID, HostAction.Token, Date.now());
  (db.tables.hosts[0] as Record<string, unknown>).public_key = keys.publicKey;
  const request = new Request('https://oh.feega.app/api/v1/hosts/abcdefghij/token', {
    method: 'POST',
    headers: { [PROOF_HEADER]: proof, 'content-type': 'application/json' },
    body: JSON.stringify({ version: '1', platform: 'darwin', projects })
  });

  return hostTokenHandler(request, HID, () => db);
};

beforeEach(() => {
  mocks.env.RELAY_SIGNING_SECRET = 'relay-secret';
});

describe('the projects of a computer', () => {
  it('stores the list with the token call of the host', async () => {
    const db = seed();

    const reply = await tokenCall(db, PROJECTS);

    expect(reply.status).toBe(200);
    expect(db.tables.host_projects).toMatchObject(stored(PROJECTS));
    expect(db.tables.hosts[0].projects).toBeUndefined();
  });

  it('replaces the list on the next call', async () => {
    const db = seed(stored(PROJECTS));

    await tokenCall(db, [PROJECTS[1]]);

    expect(db.tables.host_projects).toMatchObject(stored([PROJECTS[1]]));
    expect(db.tables.host_projects).toHaveLength(1);
  });

  it.each([
    ['a folder path', [{ ...PROJECTS[0], dir: '/Users/ada/shop' }]],
    ['too many', Array.from({ length: 51 }, (_, at) => ({ key: at.toString(16).padStart(16, '0'), name: `P${at}`, open: false }))],
    ['a long name', [{ ...PROJECTS[0], name: 'x'.repeat(121) }]],
    ['a bad key', [{ ...PROJECTS[0], key: 'nope' }]]
  ])('refuses a wrong shape: %s', async (_what, projects) => {
    const db = seed();

    const reply = await tokenCall(db, projects);

    expect(reply.status).toBe(400);
    expect(db.tables.host_projects).toEqual([]);
  });

  it('gives the list only to the owner of the computer', async () => {
    const db = seed(stored(PROJECTS));

    const owner = await ownerList(db);
    const colleague = await ownerList(db, 'dev');

    expect(owner.projects).toEqual(PROJECTS);
    expect(colleague.projects).toBeUndefined();
  });

  it.each(['PGRST205', '42P01'])('links and lists while the table is not there yet (%s)', async (code) => {
    const db = withoutTable(seed(), code);

    const reply = await tokenCall(db, PROJECTS);

    expect(reply.status).toBe(200);
    expect((await ownerList(db)).projects).toEqual([]);
  });

  it('fails on any other fault of the table', async () => {
    const db = withoutTable(seed(), '42501');

    await expect(ownerList(db)).rejects.toThrow('host projects');
  });
});
