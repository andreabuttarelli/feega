import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const exchangeCodeForSession = vi.fn();
const landingPath = vi.fn(async () => '/p/proj1/c/canvas1');
const updateUserById = vi.fn(async (_id: string, _attrs: object) => ({ error: null }));

vi.mock('$lib/server/supabase-admin', () => ({ createAdminClient: () => ({ auth: { admin: { updateUserById } } }) }));

vi.mock('$lib/server/tenancy/landing', async (orig) => ({ ...(await orig<object>()), landingPath }));

const { GET } = await import('./+server');

const DB = { mocked: true };

async function redirectFor(query: string, db: unknown = null) {
  const event = {
    url: new URL(`https://feega.app/auth/callback${query}`),
    cookies: { get: () => undefined },
    locals: { supabase: { auth: { exchangeCodeForSession } }, db: async () => db }
  };

  try {
    await (GET as unknown as (event: unknown) => Promise<never>)(event);
  } catch (error) {
    if (isRedirect(error)) return { status: error.status, location: error.location };
    throw error;
  }

  throw new Error('Expected callback to redirect');
}

describe('OAuth callback', () => {
  beforeEach(() => updateUserById.mockClear());

  it('returns to login with an error when code exchange fails', async () => {
    exchangeCodeForSession.mockResolvedValue({ error: new Error('code expired') });

    await expect(redirectFor('?code=expired')).resolves.toEqual({
      status: 303,
      location: '/login?error=link'
    });
  });

  it('returns to login with a visible error when the provider refuses or the user cancels', async () => {
    await expect(redirectFor('?error=access_denied&error_description=cancelled')).resolves.toEqual({
      status: 303,
      location: '/login?error=oauth'
    });
  });

  it('names the blocked email domain when the signup hook refused the user', async () => {
    const description = encodeURIComponent('Please use a work or personal email address.');

    await expect(redirectFor(`?error=server_error&error_description=${description}`)).resolves.toEqual({
      status: 303,
      location: '/login?error=blockedDomain'
    });
  });

  it('lands a first-time Google user on their canvas through the entry bootstrap', async () => {
    const user = { id: 'new-google-user', app_metadata: { provider: 'google' } };
    exchangeCodeForSession.mockResolvedValue({ data: { user }, error: null });

    await expect(redirectFor('?code=ok', DB)).resolves.toEqual({
      status: 303,
      location: '/p/proj1/c/canvas1'
    });
    expect(landingPath).toHaveBeenCalledWith(DB, user, expect.anything(), null);
  });

  it('returns a signed-in user to the page that sent them to login', async () => {
    exchangeCodeForSession.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });

    await expect(redirectFor(`?code=ok&next=${encodeURIComponent('/app/cloud/open?repo=a/b')}`, DB)).resolves.toEqual({
      status: 303,
      location: '/app/cloud/open?repo=a/b'
    });
  });

  it('drops the old password when a provider is linked to an account never proven by its owner', async () => {
    const identities = [{ provider: 'email' }, { provider: 'google' }];
    exchangeCodeForSession.mockResolvedValue({ data: { user: { id: 'u1', confirmation_sent_at: null, app_metadata: {}, identities } }, error: null });

    await redirectFor('?code=ok', DB);

    expect(updateUserById).toHaveBeenCalledWith('u1', {
      password: expect.stringMatching(/.{32,}/),
      app_metadata: { email_proven_at: expect.any(Number) }
    });
  });

  it('keeps the password of an account whose owner proved the address', async () => {
    const identities = [{ provider: 'email' }, { provider: 'google' }];
    exchangeCodeForSession.mockResolvedValue({ data: { user: { id: 'u1', confirmation_sent_at: '2026-12-01T10:00:00Z', app_metadata: {}, identities } }, error: null });

    await redirectFor('?code=ok', DB);

    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('ignores a next that leaves the site', async () => {
    exchangeCodeForSession.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });

    await expect(redirectFor('?code=ok&next=//evil.com', DB)).resolves.toEqual({
      status: 303,
      location: '/p/proj1/c/canvas1'
    });
  });
});
