import { describe, expect, it, vi } from 'vitest';
import { GET } from './+server';

const STRIPE = 'https://checkout.test/c';
const BILLING = '/app/settings/billing#ai-credits-plan';

async function opened(answer: Response, path = 'credits_50?currency=USD') {
  const url = new URL(`https://feega.test/app/checkout/${path}`);
  const fetch = vi.fn(async (_path: string, _init: RequestInit) => answer);
  const locals = { safeGetSession: async () => ({ session: { access_token: 'jwt' } }) };
  const thrown = await (GET as (event: unknown) => Promise<never>)({ url, fetch, locals, params: { plan: url.pathname.split('/').at(-1) } }).catch((e) => e);

  return { to: thrown.location, status: thrown.status, fetch };
}

describe('a price clicked on the site by someone signed in', () => {
  it('goes straight to the payment of that plan, in the currency shown', async () => {
    const { to, status, fetch } = await opened(Response.json({ ok: true, url: STRIPE }));

    const [path, init] = fetch.mock.calls[0];
    expect([status, to]).toEqual([303, STRIPE]);
    expect(path).toBe('/api/v1/org/billing/credits-plan/subscribe');
    expect(JSON.parse(String(init.body))).toEqual({ plan: 'credits_50', currency: 'USD' });
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer jwt');
  });

  it('falls back to the plans when it cannot be bought, as with a plan already running', async () => {
    expect((await opened(Response.json({ error: 'already_subscribed' }, { status: 409 }))).to).toBe(BILLING);
  });
});
