import { beforeEach, describe, expect, it, vi } from 'vitest';

const updateUserById = vi.fn(async (_id: string, _attrs: object) => ({ error: null }));
vi.mock('$lib/server/supabase-admin', () => ({ createAdminClient: () => ({ auth: { admin: { updateUserById } } }) }));

const { GET } = await import('./+server');

type Outcome = { status: number; location: string };

const oldUser = { id: 'u1', confirmation_sent_at: null, app_metadata: {}, identities: [{ provider: 'email' }] };

beforeEach(() => updateUserById.mockClear());

async function confirm(query: string, error: { message: string } | null = null, user: object = oldUser): Promise<Outcome> {
  const verifyOtp = vi.fn(async () => ({ data: { user }, error }));
  const event = { url: new URL(`https://oh.feega.app/auth/confirm?${query}`), locals: { supabase: { auth: { verifyOtp } } } } as never;

  try {
    await (GET as (event: never) => Promise<Response>)(event);
  } catch (thrown) {
    const { status, location } = thrown as Outcome;

    return { status, location };
  }
  throw new Error('no redirect');
}

describe('/auth/confirm', () => {
  it('confirms a sign-up link and goes where the person was going, editor sign-in included', async () => {
    const next = '/login?cli_port=1234&cli_state=abc';

    const out = await confirm(`token_hash=h1&type=signup&next=${encodeURIComponent(next)}`);

    expect(out.location).toBe(next);
  });

  it('marks an old account proven once its owner opens a link', async () => {
    await confirm('token_hash=h1&type=recovery&next=%2Fauth%2Freset-password');

    expect(updateUserById).toHaveBeenCalledWith('u1', { app_metadata: { email_proven_at: expect.any(Number) } });
  });

  it('leaves an account that is already proven alone', async () => {
    await confirm('token_hash=h1&type=recovery&next=%2Fapp', null, { ...oldUser, app_metadata: { email_proven_at: 1 } });

    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('marks nothing when the link failed', async () => {
    await confirm('token_hash=h1&type=recovery&next=%2Fapp', { message: 'expired' });

    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('sends a failed link back to the login page', async () => {
    const out = await confirm('token_hash=h1&type=signup&next=%2Fapp', { message: 'expired' });

    expect(out.location).toBe('/login?error=link');
  });

  it('never leaves the app after confirming', async () => {
    const out = await confirm(`token_hash=h1&type=signup&next=${encodeURIComponent('https://evil.example')}`);

    expect(out.location.startsWith('/')).toBe(true);
    expect(out.location.startsWith('//')).toBe(false);
  });

  it('refuses a next path that a browser reads as another site once its tab is dropped', async () => {
    const out = await confirm(`token_hash=h1&type=signup&next=${encodeURIComponent('/\t/evil.example')}`);

    expect(out.location).toBe('/');
  });

  it('refuses a next path that leaves the app through a backslash', async () => {
    const out = await confirm(`token_hash=h1&type=signup&next=${encodeURIComponent('/\\evil.example')}`);

    expect(out.location).toBe('/');
  });
});
