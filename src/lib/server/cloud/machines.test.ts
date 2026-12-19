import { describe, expect, it } from 'vitest';
import { fakeDb } from './testing/fake-db';
import { listMachines, ONLINE_WINDOW_MS } from './machines';

const ORG = 'org-1';
const NOW = new Date('2026-12-19T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

const seed = () =>
  fakeDb({
    profiles: [
      { id: 'owner', name: 'Ada Lovelace', email: 'ada@x.test', avatar_url: 'https://img.test/ada.png' },
      { id: 'bo', name: 'Bo', email: 'bo@x.test' },
      { id: 'cy', name: 'Cy', email: 'cy@x.test' }
    ],
    hosts: [
      { id: 'abcdefghij', org_id: ORG, owner_user_id: 'owner', name: 'Studio Mac', kind: 'own', platform: 'darwin', version: '1.4.0', last_seen_at: ago(30_000), revoked_at: null },
      { id: 'bcdefghijk', org_id: ORG, owner_user_id: 'bo', name: 'Cloud box', kind: 'cloud', platform: 'linux', version: '1.3.2', last_seen_at: ago(ONLINE_WINDOW_MS + 1000), revoked_at: null },
      { id: 'cdefghijkl', org_id: ORG, owner_user_id: 'bo', name: 'Gone', kind: 'own', last_seen_at: null, revoked_at: ago(1000) },
      { id: 'defghijklm', org_id: 'org-2', owner_user_id: 'x', name: 'Other team', kind: 'own', last_seen_at: null, revoked_at: null }
    ],
    host_members: [
      { host_id: 'abcdefghij', org_id: ORG, user_id: 'bo', role: 'editor', removed_at: null },
      { host_id: 'abcdefghij', org_id: ORG, user_id: 'cy', role: 'viewer', removed_at: ago(5000) }
    ]
  });

const as = (userId: string, orgRole: 'owner' | 'admin' | 'developer') => listMachines(seed(), { orgId: ORG, userId, orgRole }, NOW);

describe('listMachines', () => {
  it("lists the machines of the team, not revoked ones and not another team's", async () => {
    const machines = await as('owner', 'owner');

    expect(machines.map((machine) => machine.name)).toEqual(['Studio Mac', 'Cloud box']);
  });

  it('says who owns each machine', async () => {
    const [mac] = await as('owner', 'owner');

    expect(mac.owner).toEqual({ userId: 'owner', name: 'Ada Lovelace', avatar: 'https://img.test/ada.png' });
  });

  it('tells online from offline by the last time it was heard from', async () => {
    const [mac, cloud] = await as('owner', 'owner');

    expect([mac.online, cloud.online]).toEqual([true, false]);
    expect(mac.lastSeenAt).toBe(ago(30_000));
  });

  it('carries kind, platform and version', async () => {
    const [mac, cloud] = await as('owner', 'owner');

    expect([mac.kind, mac.platform, mac.version]).toEqual(['own', 'darwin', '1.4.0']);
    expect([cloud.kind, cloud.platform, cloud.version]).toEqual(['cloud', 'linux', '1.3.2']);
  });

  it('lists the people on a machine with their role, never someone removed', async () => {
    const [mac, cloud] = await as('owner', 'owner');

    expect(mac.people).toEqual([{ userId: 'bo', name: 'Bo', avatar: null, role: 'editor' }]);
    expect(cloud.people).toEqual([]);
  });

  it('lets the owner of a machine and an admin manage it, nobody else', async () => {
    const asOwner = await as('owner', 'developer');
    const asAdmin = await as('cy', 'admin');
    const asPlain = await as('cy', 'developer');

    expect(asOwner.map((machine) => machine.canManage)).toEqual([true, false]);
    expect(asAdmin.map((machine) => machine.canManage)).toEqual([true, true]);
    expect(asPlain.map((machine) => machine.canManage)).toEqual([false, false]);
  });
});
