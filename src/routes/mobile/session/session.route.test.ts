import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from './+server';

type Jar = { set: ReturnType<typeof vi.fn>; getAll: () => { name: string; value: string }[] };

const ORIGIN = 'https://oh.feega.app';

const call = async (body: unknown, over: { origin?: string | null; getUser?: () => Promise<{ data: { user: unknown }; error: unknown }>; setSession?: () => Promise<{ error: unknown }> } = {}) => {
  const getUser = vi.fn(over.getUser ?? (async () => ({ data: { user: { id: 'u1' } }, error: null })));
  const setSession = vi.fn(over.setSession ?? (async () => ({ error: null })));
  const jar: Jar = { set: vi.fn(), getAll: () => [{ name: 'sb-abc-auth-token', value: 'v' }, { name: 'sb-abc-auth-token.1', value: 'w' }, { name: 'other', value: 'x' }] };
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (over.origin) {
    headers.origin = over.origin;
  }
  const request = new Request(`${ORIGIN}/mobile/session`, { method: 'POST', body: JSON.stringify(body), headers });
  const response = await POST({ request, url: new URL(request.url), cookies: jar, locals: { supabase: { auth: { getUser, setSession } } } } as never);

  return { response, getUser, setSession, jar };
};

const tokens = { access_token: 'secret-a', refresh_token: 'secret-r' };

afterEach(() => vi.restoreAllMocks());

describe('POST /mobile/session', () => {
  it('turns the app session into the site cookie session', async () => {
    const { response, setSession } = await call(tokens);

    expect(response.status).toBe(204);
    expect(setSession).toHaveBeenCalledWith(tokens);
  });

  it('checks the token with Supabase before any cookie is set', async () => {
    const { response, getUser, setSession, jar } = await call(tokens, { getUser: async () => ({ data: { user: null }, error: new Error('bad') }) });

    expect(response.status).toBe(401);
    expect(getUser).toHaveBeenCalledWith('secret-a');
    expect(setSession).not.toHaveBeenCalled();
    expect(jar.set).not.toHaveBeenCalled();
  });

  it('refuses a browser request from another origin', async () => {
    const { response, getUser, setSession } = await call(tokens, { origin: 'https://evil.example' });

    expect(response.status).toBe(403);
    expect(getUser).not.toHaveBeenCalled();
    expect(setSession).not.toHaveBeenCalled();
  });

  it('accepts our own origin and a request with none', async () => {
    expect((await call(tokens, { origin: ORIGIN })).response.status).toBe(204);
    expect((await call(tokens)).response.status).toBe(204);
  });

  it('makes the session cookies HttpOnly, Secure and SameSite Lax', async () => {
    const { jar } = await call(tokens);

    expect(jar.set).toHaveBeenCalledTimes(2);
    expect(jar.set).toHaveBeenCalledWith('sb-abc-auth-token', 'v', { path: '/', httpOnly: true, secure: true, sameSite: 'lax' });
    expect(jar.set).toHaveBeenCalledWith('sb-abc-auth-token.1', 'w', { path: '/', httpOnly: true, secure: true, sameSite: 'lax' });
  });

  it('refuses a body without both tokens', async () => {
    const { response, getUser } = await call({ access_token: 'a' });

    expect(response.status).toBe(400);
    expect(getUser).not.toHaveBeenCalled();
  });

  it('never logs the tokens', async () => {
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'info')];
    await call(tokens);
    await call(tokens, { getUser: async () => ({ data: { user: null }, error: new Error('secret-a') }) });

    expect(spies.flatMap((spy) => spy.mock.calls.flat().map(String)).join(' ')).not.toContain('secret');
  });
});
