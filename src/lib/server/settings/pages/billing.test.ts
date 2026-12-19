import { beforeEach, describe, expect, it, vi } from 'vitest';

const stripeCalls = vi.fn();

const sellableCurrencies = vi.fn();

const overviewOf = vi.fn();

vi.mock('$lib/server/subscription/manage', () => ({ overviewOf: (...args: unknown[]) => overviewOf(...args) }));
vi.mock('$lib/server/cloud-price-env', async (original) => ({ ...(await original<object>()), sellableCurrencies: () => sellableCurrencies() }));
vi.mock('$lib/server/stripe', () => ({ stripe: () => stripeCalls() }));
vi.mock('$env/dynamic/private', () => ({ env: { STRIPE_PRICE_CLOUD_MONTHLY: 'price_m', STRIPE_PRICE_CLOUD_ANNUAL: 'price_a' } }));

import { BillingPlan } from '$lib/billing-plan';
import { load } from './billing';
import { syncedRow } from '$lib/server/subscription/testing/synced-row';
import type { SubscriptionRow } from '$lib/server/subscription/synced-subscription';

type OrgRow = { seats_paid: number | null; seats_paid_until: string | null; subscription: SubscriptionRow | null };

function fakeDb(org: OrgRow, memberRoles: string[]) {
  return {
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        in: async (_column: string, roles: string[]) => ({ data: memberRoles.filter((r) => roles.includes(r)).map((role) => ({ role })), error: null }),
        maybeSingle: async () => ({ data: table === 'orgs' ? org : table === 'billing_subscriptions' ? org.subscription : null, error: null })
      };
      return chain;
    }
  };
}

function run(role: string, org: OrgRow, memberRoles: string[], headers: Record<string, string> = {}) {
  return load({
    request: new Request('https://feega.test/api/v1/me/settings/billing', { headers }),
    parent: async () => ({ org: { id: 'org-1', name: 'Acme', slug: 'acme', role } }),
    locals: { db: async () => fakeDb(org, memberRoles) }
  } as never);
}

const FREE: OrgRow = { seats_paid: null, seats_paid_until: null, subscription: null };
const subscribed = (over: Partial<SubscriptionRow> = {}): OrgRow => ({ seats_paid: 3, seats_paid_until: '2026-12-21T00:00:00.000Z', subscription: syncedRow({ item_quantity: 3, ...over }) });
const CLOUD = subscribed();
const ROLES = ['owner', 'admin', 'developer', 'viewer', 'viewer', 'viewer'];

beforeEach(() => {
  stripeCalls.mockReset();
  overviewOf.mockReset().mockResolvedValue(null);
  sellableCurrencies.mockReset();
  sellableCurrencies.mockReturnValue(['EUR']);
});

describe('billing settings page currency', () => {
  it('shows dollars to a US visitor once dollars can be charged', async () => {
    sellableCurrencies.mockReturnValue(['EUR', 'USD']);

    const data = await run('owner', FREE, ROLES, { 'x-vercel-ip-country': 'US' });

    expect(data).toMatchObject({ currency: 'USD', currencies: ['EUR', 'USD'] });
  });

  it('shows euros to a US visitor while dollars cannot be charged', async () => {
    const data = await run('owner', FREE, ROLES, { 'x-vercel-ip-country': 'US' });

    expect(data).toMatchObject({ currency: 'EUR', currencies: ['EUR'] });
  });

  it('keeps a subscribed team in the currency it is billed in', async () => {
    sellableCurrencies.mockReturnValue(['EUR', 'USD']);
    const data = await run('owner', CLOUD, ROLES, { 'x-vercel-ip-country': 'US', cookie: 'feega_currency=USD' });

    expect(data).toMatchObject({ currency: 'EUR', billedCurrency: 'EUR' });
  });
});

describe('billing settings page load', () => {
  it('shows an org without a subscription as Free, counting only editors', async () => {
    const data = await run('owner', FREE, ROLES);

    expect(data).toMatchObject({ plan: BillingPlan.Free, editors: 3, seatsPaid: 0, renewsAt: null });
    expect(stripeCalls).not.toHaveBeenCalled();
  });

  it('shows a subscribed org as Cloud with paid seats and the renewal date, without calling Stripe', async () => {
    const data = await run('owner', CLOUD, ROLES);

    expect(stripeCalls).not.toHaveBeenCalled();
    expect(data).toMatchObject({ plan: BillingPlan.Cloud, editors: 3, seatsPaid: 3, renewsAt: '2026-12-21T00:00:00.000Z', endsAt: null, pastDue: false });
  });

  it('carries a scheduled cancellation and a failed payment', async () => {
    const data = await run('owner', subscribed({ status: 'past_due', cancel_at: '2027-01-01T00:00:00+00:00' }), ROLES);

    expect(data).toMatchObject({ endsAt: '2027-01-01T00:00:00.000Z', pastDue: true });
  });

  it('lets only the owner and admins act', async () => {
    expect((await run('owner', FREE, ROLES)).canManage).toBe(true);
    expect((await run('admin', FREE, ROLES)).canManage).toBe(true);
    expect((await run('content_editor', FREE, ROLES)).canManage).toBe(false);
    expect((await run('developer', FREE, ROLES)).canManage).toBe(false);
    expect((await run('viewer', FREE, ROLES)).canManage).toBe(false);
  });
});

describe('billing settings page latency', () => {
  const OVERVIEW = { currency: 'eur', editorsBilled: 3 };

  it('hands the overview the org and nothing else to look up', async () => {
    overviewOf.mockResolvedValue(OVERVIEW);

    const data = await run('owner', CLOUD, ROLES);

    expect(overviewOf).toHaveBeenCalledWith(expect.anything(), 'org-1');
    expect(data).toMatchObject({ plan: BillingPlan.Cloud, subscription: OVERVIEW });
    expect(stripeCalls).not.toHaveBeenCalled();
  });

  it('shows no subscription for a free team', async () => {
    const data = await run('owner', FREE, ROLES);

    expect(data.subscription).toBeNull();
    expect(stripeCalls).not.toHaveBeenCalled();
  });
});
