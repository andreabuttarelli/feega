import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { keyPrintOf } from '../../../../packages/share-protocol/src/phone-link';
import type { HostRow } from './host-registry';
import { attachPhone, PhoneOutcome, type PhoneAttachPorts } from './phone-attach';

const OWNER = 'user-1';
const HOST_KEY = 'host-key';
const NOW = Date.parse('2026-12-23T12:00:00Z');
const sha256 = (data: Uint8Array) => new Uint8Array(createHash('sha256').update(data).digest());
const LINK = { hostId: 'abcdefghij', keyPrint: keyPrintOf(HOST_KEY, sha256) };

const host = (over: Partial<HostRow> = {}): HostRow => ({ id: 'abcdefghij', org_id: 'org-1', owner_user_id: OWNER, name: 'Studio Mac', kind: 'own', platform: 'darwin', version: '1', shared: false, revoked_at: null, last_seen_at: new Date(NOW - 1000).toISOString(), paired_at: 'then', remote_enabled: true, public_key: HOST_KEY, ...over });

const ports = (over: Partial<PhoneAttachPorts> = {}): PhoneAttachPorts => ({
  find: async () => ({ host: host(), orgRole: 'owner', member: null }),
  attach: async (found) => ({ url: `https://${found.id}.relay.test/__feega/auth?token=t#hk=${HOST_KEY}`, hostKey: HOST_KEY, ownerGrant: 'grant' }),
  ...over
});

describe('a phone link opened in the browser', () => {
  it('opens the computer of the signed-in account', async () => {
    const answer = await attachPhone(ports(), LINK, OWNER, NOW);

    expect(answer).toEqual({ outcome: PhoneOutcome.Ready, url: expect.stringContaining('relay.test'), name: 'Studio Mac', platform: 'darwin' });
  });

  it('refuses a computer that is not found', async () => {
    expect(await attachPhone(ports({ find: async () => null }), LINK, OWNER, NOW)).toEqual({ outcome: PhoneOutcome.OtherAccount });
  });

  it('refuses a computer of another account, even a teammate of the same team', async () => {
    const answer = await attachPhone(ports({ find: async () => ({ host: host({ owner_user_id: 'someone-else', shared: true }), orgRole: 'developer', member: null }) }), LINK, OWNER, NOW);

    expect(answer).toEqual({ outcome: PhoneOutcome.OtherAccount });
  });

  it.each([
    [{ remote_enabled: false }, PhoneOutcome.AccessOff],
    [{ revoked_at: 'then' }, PhoneOutcome.Removed],
    [{ paired_at: null }, PhoneOutcome.NotReady]
  ])('says why a computer %j cannot be opened', async (over, outcome) => {
    const answer = await attachPhone(ports({ find: async () => ({ host: host(over), orgRole: 'owner', member: null }) }), LINK, OWNER, NOW);

    expect(answer).toEqual({ outcome });
  });

  it('refuses a computer whose key is not the one on the screen', async () => {
    const answer = await attachPhone(ports(), { ...LINK, keyPrint: keyPrintOf('another-key', sha256) }, OWNER, NOW);

    expect(answer).toEqual({ outcome: PhoneOutcome.KeyMismatch });
  });

  it('says the computer is off when it has not reported for three minutes', async () => {
    const answer = await attachPhone(ports({ find: async () => ({ host: host({ last_seen_at: new Date(NOW - 4 * 60_000).toISOString() }), orgRole: 'owner', member: null }) }), LINK, OWNER, NOW);

    expect(answer).toEqual({ outcome: PhoneOutcome.Offline });
  });

  it('says so when the relay is not set up', async () => {
    expect(await attachPhone(ports({ attach: async () => null }), LINK, OWNER, NOW)).toEqual({ outcome: PhoneOutcome.Unavailable });
  });
});
