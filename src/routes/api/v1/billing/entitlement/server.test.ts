import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaidSource, type SourceFacts } from '$lib/server/subscription/paid-source';
import { StripeStatus, type SubscriptionFacts } from '$lib/server/subscription/entitlements';

const ORG = '0b1f6a52-7c1e-4b0e-9d58-3b0a8d9c1e11';
const FUTURE = '2999-01-01T00:00:00.000Z';

const paid: SubscriptionFacts = { status: StripeStatus.Active, editors: 1, trialEndsAt: null, endsAt: null, periodEndsAt: FUTURE, paymentFailedAt: null };

let sources: SourceFacts = { [PaidSource.Web]: null, [PaidSource.Store]: null };
let mayBuy = true;
let orgVisible = true;

vi.mock('$lib/server/api/bearer-page', () => ({
  ORG_PARAM: 'org',
  bearerOf: async (request: Request) =>
    request.headers.get('authorization')
      ? { token: 't', user: { id: 'u1' }, db: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: orgVisible ? { id: ORG } : null }) }) }) }) } }
      : new Response('{}', { status: 401 })
}));
vi.mock('$lib/server/subscription/paid-source-db', () => ({ readSources: async () => sources }));
vi.mock('$lib/server/org-billing', () => ({ mayBill: async () => mayBuy }));

const { GET } = await import('./+server');

const call = (org: string | null, authorization = 'Bearer jwt') => {
  const url = new URL(`https://feega.test/api/v1/billing/entitlement${org ? `?org=${org}` : ''}`);

  return (GET as (e: unknown) => Promise<Response>)({ request: new Request(url, { headers: authorization ? { authorization } : {} }), url });
};

describe('GET /api/v1/billing/entitlement', () => {
  beforeEach(() => {
    sources = { [PaidSource.Web]: null, [PaidSource.Store]: null };
    mayBuy = true;
    orgVisible = true;
  });

  it('refuses a caller without a bearer', async () => {
    expect((await call(ORG, '')).status).toBe(401);
  });

  it('answers 404 for an org the caller cannot see', async () => {
    orgVisible = false;

    expect((await call(ORG)).status).toBe(404);
  });

  it('a free org may buy and is not pro', async () => {
    const body = await (await call(ORG)).json();

    expect(body.data).toEqual({ orgId: ORG, pro: false, source: null, canBuy: true });
  });

  it('a web subscription makes the org pro from the web', async () => {
    sources = { [PaidSource.Web]: paid, [PaidSource.Store]: null };

    const body = await (await call(ORG)).json();

    expect(body.data).toMatchObject({ pro: true, source: PaidSource.Web });
  });

  it('a store subscription makes the org pro from the store', async () => {
    sources = { [PaidSource.Web]: null, [PaidSource.Store]: paid };

    expect((await (await call(ORG)).json()).data).toMatchObject({ pro: true, source: PaidSource.Store });
  });

  it('a member who may not bill cannot buy', async () => {
    mayBuy = false;

    expect((await (await call(ORG)).json()).data.canBuy).toBe(false);
  });
});
