import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn(), setSession: vi.fn() }));

vi.mock('./supabase', () => ({ supabase: { auth } }));

import { finish } from './finish';

beforeEach(() => {
  auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
  auth.setSession.mockReset().mockResolvedValue({ error: null });
});

describe('finish', () => {
  it('trades the code in the web callback url for a session', async () => {
    expect(await finish('http://localhost:8099/auth/callback?code=fake-1')).toBeNull();

    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('fake-1');
  });

  it('trades a code only once, whichever screen sees the link first', async () => {
    await finish('feega-mobile://auth/callback?code=fake-2');
    await finish('feega-mobile://auth/callback?code=fake-2');

    expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });

  it('sets the session from tokens in the fragment', async () => {
    await finish('feega-mobile://auth/callback#access_token=a&refresh_token=r');

    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' });
  });

  it('hands back the message when Supabase refuses the code', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: { message: 'invalid flow state' } });

    expect(await finish('http://localhost:8099/auth/callback?code=fake-3')).toBe('invalid flow state');
  });

  it('hands back the provider error without calling Supabase', async () => {
    expect(await finish('http://localhost:8099/auth/callback?error=access_denied&error_description=Nope')).toBe('Nope');
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });
});
