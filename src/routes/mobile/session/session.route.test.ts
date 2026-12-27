import { describe, expect, it, vi } from 'vitest';
import { POST } from './+server';

const call = async (body: unknown, setSession = vi.fn(async () => ({ error: null }))) => {
  const request = new Request('https://oh.feega.app/mobile/session', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  const response = await POST({ request, locals: { supabase: { auth: { setSession } } } } as never);

  return { response, setSession };
};

describe('POST /mobile/session', () => {
  it('turns the app session into the site cookie session', async () => {
    const { response, setSession } = await call({ access_token: 'a', refresh_token: 'r' });

    expect(response.status).toBe(204);
    expect(setSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' });
  });

  it('refuses a body without both tokens', async () => {
    const { response, setSession } = await call({ access_token: 'a' });

    expect(response.status).toBe(400);
    expect(setSession).not.toHaveBeenCalled();
  });

  it('refuses a session Supabase rejects', async () => {
    const { response } = await call({ access_token: 'a', refresh_token: 'r' }, vi.fn(async () => ({ error: new Error('bad') })));

    expect(response.status).toBe(401);
  });
});
