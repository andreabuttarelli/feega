import { beforeEach, describe, expect, it, vi } from 'vitest';

const seatSubscription = vi.fn();

const sellableCurrencies = vi.fn();

const overviewOf = vi.fn();

vi.mock('$lib/server/subscription/manage', () => ({ overviewOf: (...args: unknown[]) => overviewOf(...args) }));
vi.mock('$lib/server/cloud-price-env', () => ({ sellableCurrencies: () => sellableCurrencies() }));
vi.mock('$lib/server/stripe', () => ({
  seatSubscription: (...args: unknown[]) => seatSubscription(...args)
}));

import { BillingPlan } from '$lib/billing-plan';
import { load } from './billing';

type OrgRow = { stripe_subscription_id: string | null; seats_paid: number | null; seats_paid_until: string | null };

function fakeDb(org: OrgRow, memberRoles: string[]) {
  return {
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        in: async (_column: string, roles: string[]) => ({ data: memberRoles.filter((r) => roles.includes(r)).map((role) => ({ role })), error: null }),
        maybeSingle: async () => ({ data: table === 'orgs' ? org : null, error: null })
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

const FREE: OrgRow = { stripe_subscription_id: null, seats_paid: null, seats_paid_until: null };
const CLOUD: OrgRow = { stripe_subscription_id: 'sub_1', seats_paid: 3, seats_paid_until: '2026-12-21T00:00:00.000Z' };
const ROLES = ['owner', 'admin', 'developer', 'viewer', 'viewer', 'viewer'];

beforeEach(() => {
  seatSubscription.mockReset();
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
    seatSubscription.mockResolvedValue({ itemId: 'si_1', quantity: 3, currency: 'EUR', perEditor: true, status: 'active', endsAt: null, periodEnd: null, interval: 'monthly' });

    const data = await run('owner', CLOUD, ROLES, { 'x-vercel-ip-country': 'US', cookie: 'feega_currency=USD' });

    expect(data).toMatchObject({ currency: 'EUR', billedCurrency: 'EUR' });
  });
});

describe('billing settings page load', () => {
  it('shows an org without a subscription as Free, counting only editors', async () => {
    const data = await run('owner', FREE, ROLES);

    expect(data).toMatchObject({ plan: BillingPlan.Free, editors: 3, seatsPaid: 0, renewsAt: null });
    expect(seatSubscription).not.toHaveBeenCalled();
  });

  it('shows a subscribed org as Cloud with paid seats and the renewal date from Stripe', async () => {
    seatSubscription.mockResolvedValue({ itemId: 'si_1', quantity: 3, perEditor: true, status: 'active', endsAt: null, periodEnd: '2026-12-21T00:00:00.000Z' });

    const data = await run('owner', CLOUD, ROLES);

    expect(seatSubscription).toHaveBeenCalledWith('sub_1');
    expect(data).toMatchObject({ plan: BillingPlan.Cloud, editors: 3, seatsPaid: 3, renewsAt: '2026-12-21T00:00:00.000Z', endsAt: null, pastDue: false });
  });

  it('carries a scheduled cancellation and a failed payment', async () => {
    seatSubscription.mockResolvedValue({ itemId: 'si_1', quantity: 3, perEditor: true, status: 'past_due', endsAt: '2027-01-01T00:00:00.000Z', periodEnd: '2026-12-21T00:00:00.000Z' });

    const data = await run('owner', CLOUD, ROLES);

    expect(data).toMatchObject({ endsAt: '2027-01-01T00:00:00.000Z', pastDue: true });
  });

  it('lets only the owner and admins act', async () => {
    expect((await run('owner', FREE, ROLES)).canManage).toBe(true);
    expect((await run('admin', FREE, ROLES)).canManage).toBe(true);
    expect((await run('content_editor', FREE, ROLES)).canManage).toBe(false);
    expect((await run('developer', FREE, ROLES)).canManage).toBe(false);
    expect((await run('viewer', FREE, ROLES)).canManage).toBe(false);
  });

  it('still renders Cloud when Stripe is unreachable', async () => {
    seatSubscription.mockRejectedValue(new Error('stripe down'));

    const data = await run('owner', CLOUD, ROLES);

    expect(data).toMatchObject({ plan: BillingPlan.Cloud, renewsAt: '2026-12-21T00:00:00.000Z' });
  });
});

describe('billing settings page latency', () => {
  const SUBSCRIBED_SEATS = { itemId: 'si_1', quantity: 3, currency: 'EUR', perEditor: true, status: 'active', endsAt: null, periodEnd: null, interval: 'monthly' };
  const OVERVIEW = { currency: 'eur', editorsBilled: 3 };

  it('reads the subscription overview while the seat state is still being read', async () => {
    let finishSeats: (seats: unknown) => void = () => {};
    seatSubscription.mockReturnValueOnce(new Promise((resolve) => (finishSeats = resolve)));
    overviewOf.mockResolvedValue(OVERVIEW);

    const pending = run('owner', CLOUD, ROLES);
    await vi.waitFor(() => expect(overviewOf).toHaveBeenCalled());
    finishSeats(SUBSCRIBED_SEATS);

    await expect(pending).resolves.toMatchObject({ plan: BillingPlan.Cloud, subscription: OVERVIEW });
  });

  it('hands the overview the subscription and the customer the org row holds', async () => {
    seatSubscription.mockResolvedValue(SUBSCRIBED_SEATS);
    const org = { ...CLOUD, stripe_customer_id: 'cus_1' };

    await run('owner', org, ROLES);

    expect(overviewOf).toHaveBeenCalledWith(expect.anything(), 'org-1', { id: 'sub_1', customerId: 'cus_1' });
  });

  it('shows no overview for a free team and never asks Stripe', async () => {
    const data = await run('owner', FREE, ROLES);

    expect(data.subscription).toBeNull();
    expect(overviewOf).not.toHaveBeenCalled();
  });
});
