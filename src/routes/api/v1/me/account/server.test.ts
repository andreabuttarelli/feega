import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ deleteAccount: vi.fn(), revoke: vi.fn(), lastSignInAt: '' }));

vi.mock('$lib/server/account/apple-revoke-env', () => ({ revokeAppleSignIn: mocks.revoke }));

vi.mock('$lib/server/api/bearer-page', () => ({ bearerOf: async () => ({ db: {}, user: { id: 'user-1', last_sign_in_at: mocks.lastSignInAt } }) }));
vi.mock('$lib/server/account/account-server', async (original) => ({ ...(await original<object>()), deleteAccount: mocks.deleteAccount }));

import { DELETE } from './+server';
import { DeletionOutcome } from '$lib/server/account/delete-account';

const call = (body: unknown) => (DELETE as (event: unknown) => Promise<Response>)({ request: new Request('https://feega.test/api/v1/me/account', { method: 'DELETE', body: JSON.stringify(body) }) }).then(async (response) => ({ response, body: await response.json() }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.lastSignInAt = new Date().toISOString();
  mocks.deleteAccount.mockResolvedValue({ outcome: DeletionOutcome.Deleted, orgIds: ['org-1'] });
});

describe('DELETE /api/v1/me/account', () => {
  it('deletes the account of a person who typed DELETE and signed in a moment ago', async () => {
    const { response } = await call({ confirm: 'DELETE' });

    expect(response.status).toBe(200);
    expect(mocks.deleteAccount).toHaveBeenCalledWith('user-1');
  });

  it('revokes the Apple sign-in with the code the app sent, after the deletion', async () => {
    await call({ confirm: 'DELETE', appleCode: 'code-1' });

    expect(mocks.revoke).toHaveBeenCalledWith('code-1');
  });

  it('still deletes when the app sends no Apple code', async () => {
    const { response } = await call({ confirm: 'DELETE' });

    expect(response.status).toBe(200);
    expect(mocks.revoke).toHaveBeenCalledWith(null);
  });

  it('deletes nothing without the confirmation word', async () => {
    const { response, body } = await call({ confirm: 'yes' });

    expect(response.status).toBe(400);
    expect(body.error).toBe('confirm');
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it('asks to sign in again when the last sign-in is old', async () => {
    mocks.lastSignInAt = new Date(Date.now() - 3_600_000).toISOString();

    const { response, body } = await call({ confirm: 'DELETE' });

    expect(response.status).toBe(403);
    expect(body.error).toBe('reauth');
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it('says a team needs a new owner first', async () => {
    mocks.deleteAccount.mockResolvedValue({ outcome: DeletionOutcome.TransferRequired, orgIds: ['org-1'] });

    const { response, body } = await call({ confirm: 'DELETE' });

    expect(response.status).toBe(409);
    expect(body.error).toBe('transfer');
  });
});
