import { describe, expect, it } from 'vitest';
import { hostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { fakeDb } from './testing/fake-db';
import { confirmPairing, PAIRING_TTL_MS, Pairing, startPairing } from './host-pairing';

const ORG = 'org-1';
const NOW = new Date('2026-12-20T12:00:00Z');

const input = async (over: Record<string, unknown> = {}) => ({ orgId: ORG, userId: 'ada', name: 'Studio Mac', publicKey: (await hostKeyPair()).publicKey, platform: 'darwin', version: '0.9.0', ...over });

describe('startPairing', () => {
  it('records an unpaired host with remote access off and gives back a code to confirm', async () => {
    const db = fakeDb({ hosts: [] });

    const started = await startPairing(db, await input(), NOW);

    expect(started).toMatchObject({ pairing: Pairing.Started, code: expect.stringMatching(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/) });
    expect(db.tables.hosts[0]).toMatchObject({ org_id: ORG, owner_user_id: 'ada', name: 'Studio Mac', kind: 'own', paired_at: null, remote_enabled: false });
  });

  it('refuses a key that is not an ed25519 public key and a blank name', async () => {
    const db = fakeDb({ hosts: [] });

    expect(await startPairing(db, await input({ publicKey: 'nope' }), NOW)).toEqual({ pairing: Pairing.InvalidKey });
    expect(await startPairing(db, await input({ name: '  ' }), NOW)).toEqual({ pairing: Pairing.InvalidName });
    expect(db.tables.hosts).toEqual([]);
  });

  it('stops one person from piling up waiting hosts', async () => {
    const db = fakeDb({ hosts: [] });
    for (let n = 0; n < 5; n++) {
      await startPairing(db, await input(), NOW);
    }

    expect(await startPairing(db, await input(), NOW)).toEqual({ pairing: Pairing.TooMany });
  });
});

describe('confirmPairing', () => {
  const started = async () => {
    const db = fakeDb({ hosts: [] });
    const first = await startPairing(db, await input(), NOW);
    if (first.pairing !== Pairing.Started) {
      throw new Error('not started');
    }

    return { db, code: first.code, id: first.id };
  };

  it('pairs the host and keeps remote access off unless the owner asked for it', async () => {
    const { db, code } = await started();

    const done = await confirmPairing(db, { orgId: ORG, userId: 'ada', code, remote: false }, NOW);

    expect(done).toMatchObject({ pairing: Pairing.Paired });
    expect(db.tables.hosts[0]).toMatchObject({ paired_at: NOW.toISOString(), remote_enabled: false, pairing_code: null });
  });

  it('turns remote access on when the owner enables it at pairing', async () => {
    const { db, code } = await started();

    await confirmPairing(db, { orgId: ORG, userId: 'ada', code: code.toLowerCase().replace('-', ' '), remote: true }, NOW);

    expect(db.tables.hosts[0].remote_enabled).toBe(true);
  });

  it('lets only the owner of the waiting host confirm it', async () => {
    const { db, code } = await started();

    expect(await confirmPairing(db, { orgId: ORG, userId: 'mallory', code, remote: true }, NOW)).toEqual({ pairing: Pairing.UnknownCode });
    expect(await confirmPairing(db, { orgId: 'org-2', userId: 'ada', code, remote: true }, NOW)).toEqual({ pairing: Pairing.UnknownCode });
    expect(db.tables.hosts[0].paired_at).toBeNull();
  });

  it('lets a code expire', async () => {
    const { db, code } = await started();

    const late = new Date(NOW.getTime() + PAIRING_TTL_MS + 1000);

    expect(await confirmPairing(db, { orgId: ORG, userId: 'ada', code, remote: true }, late)).toEqual({ pairing: Pairing.Expired });
    expect(db.tables.hosts[0].paired_at).toBeNull();
  });
});
