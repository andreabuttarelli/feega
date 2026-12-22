import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { HostAction, hostKeyPair, proofHeader, type HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { checkOwner, Owner } from './host-owner';
import { hostOwnerHandler } from './host-link-db';
import { PROOF_HEADER } from '../../../../packages/share-protocol/src/host-proof';
import { mintOwnerGrant, OWNER_GRANT_TTL_S } from './owner-grant';
import { fakeDb, type FakeDb } from './testing/fake-db';

const ID = 'abcdefghij';
const OTHER = 'bcdefghijk';
const SECRET = 'owner-only-secret';
const NOW = new Date('2026-12-22T10:00:00Z');

let keys: HostKeyPair;

const seed = (over: Record<string, unknown> = {}, members: Record<string, unknown>[] = [{ org_id: 'org-1', user_id: 'owner', role: 'owner' }]): FakeDb =>
  fakeDb({ orgs_members: members, hosts: [{ id: ID, org_id: 'org-1', owner_user_id: 'owner', name: 'Mac', kind: 'own', public_key: keys.publicKey, paired_at: '2026-12-20T11:00:00Z', remote_enabled: true, revoked_at: null, ...over }] });

const grantOf = (userId = 'owner', hostId = ID, at = NOW.getTime()) => mintOwnerGrant(SECRET, { hostId, userId }, at);

const ask = async (db: FakeDb, what: { grant?: string; userId?: string }, over: { header?: string; action?: HostAction; id?: string } = {}) =>
  checkOwner(db, { id: over.id ?? ID, proof: over.header ?? (await proofHeader(keys.privateKey, over.id ?? ID, over.action ?? HostAction.Owner, NOW.getTime())), ...what }, NOW);

beforeEach(async () => {
  keys = await hostKeyPair();
  mocks.env.OWNER_GRANT_SECRET = SECRET;
});

describe('checkOwner: the host asks the server, with its own key, who stands behind a grant', () => {
  it('confirms the owner of the host for a fresh grant', async () => {
    const answer = await ask(seed(), { grant: await grantOf() });

    expect(answer).toEqual({ owner: Owner.Yes, userId: 'owner', grantId: expect.any(String) });
  });

  it('confirms the owner again by account id while remote access stays on', async () => {
    expect(await ask(seed(), { userId: 'owner' })).toEqual({ owner: Owner.Yes, userId: 'owner' });
  });

  it('refuses a request not signed by the registered key of the host', async () => {
    const stranger = await hostKeyPair();
    const header = await proofHeader(stranger.privateKey, ID, HostAction.Owner, NOW.getTime());

    expect(await ask(seed(), { grant: await grantOf() }, { header })).toEqual({ owner: Owner.No });
    expect(await ask(seed(), { grant: await grantOf() }, { action: HostAction.Token })).toEqual({ owner: Owner.No });
    expect(await ask(seed(), { grant: await grantOf() }, { id: OTHER })).toEqual({ owner: Owner.No });
  });

  it('refuses a grant for another host', async () => {
    expect(await ask(seed(), { grant: await grantOf('owner', OTHER) })).toEqual({ owner: Owner.No });
  });

  it('refuses an expired grant', async () => {
    const old = await grantOf('owner', ID, NOW.getTime() - (OWNER_GRANT_TTL_S + 1) * 1000);

    expect(await ask(seed(), { grant: old })).toEqual({ owner: Owner.No });
  });

  it('refuses a grant made by anyone who does not hold the server only key', async () => {
    const forged = await mintOwnerGrant('relay-secret', { hostId: ID, userId: 'owner' }, NOW.getTime());

    expect(await ask(seed(), { grant: forged })).toEqual({ owner: Owner.No });
  });

  it('refuses a grant for an account that is not the owner, such as a teammate or an org admin', async () => {
    const db = seed({}, [{ org_id: 'org-1', user_id: 'owner', role: 'owner' }, { org_id: 'org-1', user_id: 'admin', role: 'admin' }]);

    expect(await ask(db, { grant: await grantOf('admin') })).toEqual({ owner: Owner.No });
    expect(await ask(db, { userId: 'admin' })).toEqual({ owner: Owner.No });
  });

  it('stops confirming the owner the moment remote access is off, the host is revoked or unpaired', async () => {
    for (const change of [{ remote_enabled: false }, { revoked_at: '2026-12-22T09:00:00Z' }, { paired_at: null }]) {
      expect(await ask(seed(change), { userId: 'owner' })).toEqual({ owner: Owner.No });
    }
  });

  it('stops confirming an owner who has left the organisation', async () => {
    expect(await ask(seed({}, []), { userId: 'owner' })).toEqual({ owner: Owner.No });
  });

  it('refuses a request with neither a grant nor an account', async () => {
    expect(await ask(seed(), {})).toEqual({ owner: Owner.No });
  });

  it('confirms nobody when the server has no grant key', async () => {
    delete mocks.env.OWNER_GRANT_SECRET;

    expect(await ask(seed(), { grant: await grantOf() })).toEqual({ owner: Owner.No });
  });
});

describe('the owner route', () => {
  const post = async (db: FakeDb, body: object, id = ID) =>
    hostOwnerHandler(new Request('https://oh.feega.app', { method: 'POST', body: JSON.stringify(body), headers: { [PROOF_HEADER]: await proofHeader(keys.privateKey, id, HostAction.Owner, Date.now()) } }), id, () => db);

  it('answers the owner and the grant id with 200', async () => {
    const response = await post(seed(), { grant: await mintOwnerGrant(SECRET, { hostId: ID, userId: 'owner' }, Date.now()) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ userId: 'owner', grantId: expect.any(String) });
  });

  it('answers 403 for anyone it does not know as the owner', async () => {
    const response = await post(seed(), { grant: await mintOwnerGrant(SECRET, { hostId: ID, userId: 'mallory' }, Date.now()) });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'not_the_owner' });
  });

  it('answers 401 for a host id that is not one', async () => {
    expect((await post(seed(), {}, 'nope')).status).toBe(401);
  });
});
