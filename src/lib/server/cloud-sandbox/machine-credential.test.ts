import { describe, expect, it } from 'vitest';
import { CREDENTIAL_PREFIX, CREDENTIAL_TTL_MS, mintCredential, verifyCredential } from './machine-credential';

const SECRET = 'relay-signing-secret';
const NOW = 1_800_000_000_000;
const claims = { sbx: 'sbx-1', org: 'org-1', sub: 'user-1' };

describe('machine credential', () => {
  it('round trips the sandbox, team and opener', async () => {
    const token = await mintCredential(claims, SECRET, NOW);

    expect(token.startsWith(CREDENTIAL_PREFIX)).toBe(true);
    expect(await verifyCredential(token, SECRET, NOW + 1000)).toEqual({ ...claims, exp: NOW + CREDENTIAL_TTL_MS });
  });

  it('is dead after its expiry', async () => {
    const token = await mintCredential(claims, SECRET, NOW);

    expect(await verifyCredential(token, SECRET, NOW + CREDENTIAL_TTL_MS)).toBeNull();
  });

  it('is refused with another secret, a changed payload or no prefix', async () => {
    const token = await mintCredential(claims, SECRET, NOW);
    const [head, tail] = token.split('.');
    const forged = `${CREDENTIAL_PREFIX}${btoa(JSON.stringify({ ...claims, org: 'org-2', exp: NOW + CREDENTIAL_TTL_MS }))}.${tail}`;

    expect(await verifyCredential(token, 'other', NOW)).toBeNull();
    expect(await verifyCredential(forged, SECRET, NOW)).toBeNull();
    expect(await verifyCredential(token.slice(CREDENTIAL_PREFIX.length), SECRET, NOW)).toBeNull();
    expect(head.startsWith(CREDENTIAL_PREFIX)).toBe(true);
  });

  it('is not a token the other routes could take for a session', async () => {
    expect((await mintCredential(claims, SECRET, NOW)).split('.')).toHaveLength(2);
  });

  it('round trips an optional project claim', async () => {
    const withProject = { ...claims, prj: 'proj-1' };
    const token = await mintCredential(withProject, SECRET, NOW);

    expect(await verifyCredential(token, SECRET, NOW + 1000)).toEqual({ ...withProject, exp: NOW + CREDENTIAL_TTL_MS });
  });

  it.each([123, null, true, { id: 'proj-1' }, ['proj-1']])('refuses a token whose project claim is not a string: %j', async (bad) => {
    const token = await mintCredential({ ...claims, prj: bad as unknown as string }, SECRET, NOW);

    expect(await verifyCredential(token, SECRET, NOW)).toBeNull();
  });
});
