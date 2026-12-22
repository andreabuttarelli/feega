import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { appleKeyFrom, revokeApple, RevokeResult, type AppleKey } from './apple-revoke';

const privateKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const key: AppleKey = { teamId: 'TEAM', clientId: 'app.feega.mobile', keyId: 'KEY', privateKey };

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('appleKeyFrom', () => {
  it('is null until every setting is there', () => {
    expect(appleKeyFrom({})).toBeNull();
    expect(appleKeyFrom({ APPLE_TEAM_ID: 'T', APPLE_CLIENT_ID: 'c', APPLE_KEY_ID: 'k' })).toBeNull();
  });

  it('reads the key with its line breaks written as backslash n', () => {
    const found = appleKeyFrom({ APPLE_TEAM_ID: 'T', APPLE_CLIENT_ID: 'c', APPLE_KEY_ID: 'k', APPLE_PRIVATE_KEY: 'a\\nb' });

    expect(found?.privateKey).toBe('a\nb');
  });
});

describe('revokeApple', () => {
  it('does nothing and says so when there is no key', async () => {
    const send = vi.fn();

    expect(await revokeApple({ code: 'c', key: null, send })).toBe(RevokeResult.NoKey);
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing when the app sent no Apple code', async () => {
    const send = vi.fn();

    expect(await revokeApple({ code: null, key, send })).toBe(RevokeResult.NoCode);
    expect(send).not.toHaveBeenCalled();
  });

  it('swaps the code for a token and revokes it', async () => {
    const send = vi.fn().mockResolvedValueOnce(reply({ refresh_token: 'r1' })).mockResolvedValueOnce(reply({}));

    expect(await revokeApple({ code: 'c', key, send })).toBe(RevokeResult.Revoked);
    expect(send.mock.calls[0][0]).toBe('https://appleid.apple.com/auth/token');
    expect(send.mock.calls[1][0]).toBe('https://appleid.apple.com/auth/revoke');
    expect(String(send.mock.calls[1][1].body)).toContain('token=r1');
  });

  it('reports a failure without throwing', async () => {
    const send = vi.fn().mockResolvedValue(reply({ error: 'invalid_grant' }, 400));

    expect(await revokeApple({ code: 'c', key, send })).toBe(RevokeResult.Failed);
  });
});
