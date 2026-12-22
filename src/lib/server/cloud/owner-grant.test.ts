import { describe, expect, it } from 'vitest';
import { OWNER_GRANT_TTL_S, mintOwnerGrant, readOwnerGrant } from './owner-grant';

const SECRET = 'owner-only-secret';
const RELAY_SECRET = 'relay-secret';
const NOW = 1_800_000_000_000;
const HOST = 'abcdefghij';

const grant = (over: Partial<{ hostId: string; userId: string }> = {}) => ({ hostId: HOST, userId: 'owner', ...over });

describe('the owner grant', () => {
  it('names the host, the owner and a one-off id, and lasts a minute', async () => {
    const token = await mintOwnerGrant(SECRET, grant(), NOW);

    expect(await readOwnerGrant(SECRET, token, NOW)).toEqual({ hostId: HOST, userId: 'owner', grantId: expect.any(String) });
    expect(await readOwnerGrant(SECRET, token, NOW + (OWNER_GRANT_TTL_S - 1) * 1000)).not.toBeNull();
    expect(await readOwnerGrant(SECRET, token, NOW + OWNER_GRANT_TTL_S * 1000)).toBeNull();
  });

  it('gives every grant its own id', async () => {
    const first = await readOwnerGrant(SECRET, await mintOwnerGrant(SECRET, grant(), NOW), NOW);
    const second = await readOwnerGrant(SECRET, await mintOwnerGrant(SECRET, grant(), NOW), NOW);

    expect(first!.grantId).not.toBe(second!.grantId);
  });

  it('is not readable with the key the relay holds, so a compromised relay cannot make one', async () => {
    const forged = await mintOwnerGrant(RELAY_SECRET, grant(), NOW);

    expect(await readOwnerGrant(SECRET, forged, NOW)).toBeNull();
  });

  it('refuses a changed payload, a changed signature and anything that is not a grant', async () => {
    const token = await mintOwnerGrant(SECRET, grant(), NOW);
    const [payload, mac] = token.split('.');
    const other = (await mintOwnerGrant(SECRET, grant({ userId: 'mallory' }), NOW)).split('.')[0];

    expect(await readOwnerGrant(SECRET, `${other}.${mac}`, NOW)).toBeNull();
    expect(await readOwnerGrant(SECRET, `${payload}.${mac.slice(0, -2)}AA`, NOW)).toBeNull();
    expect(await readOwnerGrant(SECRET, 'a.b.c', NOW)).toBeNull();
    expect(await readOwnerGrant(SECRET, '', NOW)).toBeNull();
    expect(await readOwnerGrant('', token, NOW)).toBeNull();
  });
});
