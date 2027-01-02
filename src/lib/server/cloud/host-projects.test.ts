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

const seed = (over: Record<string, unknown> = {}): FakeDb =>
  fakeDb({
    hosts: [{ id: HID, org_id: ORG, owner_user_id: OWNER, name: 'Studio', kind: 'own', shared: true, revoked_at: null, paired_at: 'then', remote_enabled: true, last_seen_at: null, ...over }],
    host_members: [],
    profiles: [
      { id: OWNER, name: 'Owner', email: 'owner@x.test' },
      { id: 'dev', name: 'Dev', email: 'dev@x.test' }
    ]
  });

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
    expect(db.tables.hosts[0].projects).toEqual(PROJECTS);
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
    expect(db.tables.hosts[0].projects).toBeUndefined();
  });

  it('gives the list only to the owner of the computer', async () => {
    const db = seed({ projects: PROJECTS });
    const now = new Date();

    const owner = (await listMachines(db, { orgId: ORG, userId: OWNER, orgRole: 'owner' }, now))[0];
    const colleague = (await listMachines(db, { orgId: ORG, userId: 'dev', orgRole: 'developer' }, now))[0];

    expect(owner.projects).toEqual(PROJECTS);
    expect(colleague.projects).toBeUndefined();
  });
});
