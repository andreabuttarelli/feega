import { describe, expect, it, vi } from 'vitest';

const { GET } = await import('./+server');

type Outcome = { status: number; location: string };

async function confirm(query: string, error: { message: string } | null = null): Promise<Outcome> {
  const verifyOtp = vi.fn(async () => ({ error }));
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

  it('sends a failed link back to the login page', async () => {
    const out = await confirm('token_hash=h1&type=signup&next=%2Fapp', { message: 'expired' });

    expect(out.location).toBe('/login?error=link');
  });

  it('never leaves the app after confirming', async () => {
    const out = await confirm(`token_hash=h1&type=signup&next=${encodeURIComponent('https://evil.example')}`);

    expect(out.location.startsWith('/')).toBe(true);
    expect(out.location.startsWith('//')).toBe(false);
  });
});
