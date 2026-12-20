import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { HostAction, hostKeyPair, proofHeader, type HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { fakeDb, type FakeDb } from './testing/fake-db';
import { Audience, TokenCheck, verifyToken } from './token';
import { HOST_TOKEN_TTL_S, issueHostToken, Link } from './host-link';

const ID = 'abcdefghij';
const SECRET = 'relay-secret';
const NOW = new Date();

let keys: HostKeyPair;

const seed = (over: Record<string, unknown> = {}): FakeDb =>
  fakeDb({ hosts: [{ id: ID, org_id: 'org-1', owner_user_id: 'owner', name: 'Mac', kind: 'own', public_key: keys.publicKey, paired_at: '2026-12-20T11:00:00Z', remote_enabled: true, revoked_at: null, last_seen_at: null, ...over }] });

const ask = async (db: FakeDb, over: { id?: string; header?: string; action?: HostAction } = {}) =>
  issueHostToken(db, { id: over.id ?? ID, proof: over.header ?? (await proofHeader(keys.privateKey, ID, over.action ?? HostAction.Token, NOW.getTime())), version: '0.9.0', platform: 'linux' }, NOW);

beforeEach(async () => {
  keys = await hostKeyPair();
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
});

describe('issueHostToken', () => {
  it('gives a paired host with remote access on a host token for its own room, and marks it seen', async () => {
    const db = seed();

    const issued = await ask(db);

    if (issued.link !== Link.Token) {
      throw new Error(`refused: ${issued.link}`);
    }
    const verdict = await verifyToken(issued.token, SECRET);
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: ID, role: 'host', sub: 'owner', org: 'org-1', aud: Audience.Host, perm: true } });
    expect(issued.expiresIn).toBe(HOST_TOKEN_TTL_S);
    expect(db.tables.hosts[0]).toMatchObject({ last_seen_at: NOW.toISOString(), version: '0.9.0', platform: 'linux' });
  });

  it('refuses a request not signed by the registered key', async () => {
    const stranger = await hostKeyPair();
    const header = await proofHeader(stranger.privateKey, ID, HostAction.Token, NOW.getTime());

    expect(await ask(seed(), { header })).toEqual({ link: Link.Refused });
    expect(await ask(seed(), { action: HostAction.Revoke })).toEqual({ link: Link.Refused });
    expect(await ask(seed(), { id: 'bcdefghijk' })).toEqual({ link: Link.Refused });
  });

  it('waits while the pairing code is not confirmed', async () => {
    expect(await ask(seed({ paired_at: null, remote_enabled: false }))).toEqual({ link: Link.Waiting });
  });

  it('gives no token while remote access is off, but still marks the host seen', async () => {
    const db = seed({ remote_enabled: false });

    expect(await ask(db)).toEqual({ link: Link.RemoteOff });
    expect(db.tables.hosts[0].last_seen_at).toBe(NOW.toISOString());
  });

  it('gives no token to a revoked host', async () => {
    const db = seed({ revoked_at: '2026-12-20T11:30:00Z' });

    expect(await ask(db)).toEqual({ link: Link.Revoked });
    expect(db.tables.hosts[0].last_seen_at).toBeNull();
  });
});
