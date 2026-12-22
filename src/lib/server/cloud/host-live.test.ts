import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { AdminOp, type AdminCommand } from '../../../../packages/share-protocol/src/admin';
import { fakeDb } from './testing/fake-db';
import { Audience, TokenCheck, verifyToken } from './token';
import { dropMember, lowerMember, revokeHost, revokeStaleHosts } from './host-live';

const ORG = 'org-1';
const SECRET = 'relay-secret';

type Sent = { url: string; command: AdminCommand; sid: string };

let sent: Sent[];

async function record(url: string, init: RequestInit) {
  const token = String((init.headers as Record<string, string>).authorization).replace('Bearer ', '');
  const verdict = await verifyToken(token, SECRET);
  if (verdict.check !== TokenCheck.Valid || verdict.claims.aud !== Audience.Admin) {
    return new Response(null, { status: 403 });
  }
  sent.push({ url, command: JSON.parse(String(init.body)), sid: verdict.claims.sid });

  return new Response(null, { status: 200 });
}

const seed = () =>
  fakeDb({
    hosts: [
      { id: 'abcdefghij', org_id: ORG, owner_user_id: 'owner', revoked_at: null },
      { id: 'bcdefghijk', org_id: ORG, owner_user_id: 'owner', revoked_at: null },
      { id: 'cdefghijkl', org_id: 'org-2', owner_user_id: 'x', revoked_at: null }
    ],
    host_members: [{ host_id: 'abcdefghij', org_id: ORG, user_id: 'bo', role: 'editor', removed_at: null }]
  });

beforeEach(() => {
  sent = [];
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
  mocks.env.RELAY_HTTP_URL = 'https://relay.test';
  vi.stubGlobal('fetch', record);
});

describe('dropMember', () => {
  it('removes the member from every host of the org and kicks them live', async () => {
    const db = seed();

    await dropMember(db, ORG, 'bo');

    expect(sent.map((s) => [s.sid, s.command])).toEqual([
      ['abcdefghij', { op: AdminOp.Kick, userId: 'bo' }],
      ['bcdefghijk', { op: AdminOp.Kick, userId: 'bo' }]
    ]);
    for (const hostId of ['abcdefghij', 'bcdefghijk']) {
      expect(db.tables.host_members.find((row) => row.user_id === 'bo' && row.host_id === hostId)?.removed_at).toBeTruthy();
    }
  });

  it('leaves other orgs alone', async () => {
    await dropMember(seed(), ORG, 'bo');

    expect(sent.some((s) => s.sid === 'cdefghijkl')).toBe(false);
  });
});

describe('lowerMember', () => {
  it('drops an editor to viewer live on every host of the org', async () => {
    await lowerMember(seed(), ORG, 'bo');

    expect(sent.map((s) => s.command)).toEqual([
      { op: AdminOp.Role, userId: 'bo', role: 'viewer' },
      { op: AdminOp.Role, userId: 'bo', role: 'viewer' }
    ]);
  });
});

describe('revokeHost', () => {
  it('marks the host revoked and closes its room', async () => {
    const db = seed();

    await revokeHost(db, { id: 'abcdefghij', org_id: ORG });

    expect(db.tables.hosts[0].revoked_at).toBeTruthy();
    expect(sent.map((s) => [s.sid, s.command])).toEqual([['abcdefghij', { op: AdminOp.Revoke }]]);
  });

  it('still records the revoke when the relay cannot be reached', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('down');
    });
    const db = seed();

    await revokeHost(db, { id: 'abcdefghij', org_id: ORG });

    expect(db.tables.hosts[0].revoked_at).toBeTruthy();
  });
});

describe('revokeStaleHosts', () => {
  const NOW = new Date('2026-12-20T12:00:00Z');
  const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

  it('revokes hosts unseen for 30 days and closes their relay room', async () => {
    const db = fakeDb({
      hosts: [
        { id: 'abcdefghij', org_id: ORG, owner_user_id: 'o', last_seen_at: ago(31), created_at: ago(90), revoked_at: null },
        { id: 'bcdefghijk', org_id: ORG, owner_user_id: 'o', last_seen_at: ago(29), created_at: ago(90), revoked_at: null },
        { id: 'cdefghijkl', org_id: ORG, owner_user_id: 'o', last_seen_at: null, created_at: ago(40), revoked_at: null },
        { id: 'defghijklm', org_id: ORG, owner_user_id: 'o', last_seen_at: ago(60), created_at: ago(90), revoked_at: ago(5) }
      ]
    });

    const revoked = await revokeStaleHosts(db, NOW);

    expect(revoked.sort()).toEqual(['abcdefghij', 'cdefghijkl']);
    expect(db.tables.hosts.map((host) => host.revoked_at !== null)).toEqual([true, false, true, true]);
    expect(sent.map((call) => call.command.op)).toEqual([AdminOp.Revoke, AdminOp.Revoke]);
  });
});
