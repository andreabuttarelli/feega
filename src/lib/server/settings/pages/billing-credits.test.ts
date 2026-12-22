import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/subscription/manage', () => ({ overviewOf: async () => null }));
const world = vi.hoisted(() => ({ sellable: ['EUR'] as string[], customer: null as { id: string; currency: string } | null }));
vi.mock('$lib/server/cloud-price-env', async (original) => ({ ...(await original<object>()), sellableCurrencies: () => world.sellable }));
vi.mock('$lib/server/stripe', () => ({ customerCurrency: async (id: string) => (world.customer?.id === id ? world.customer.currency : null) }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/ai-credits/addon-store', () => ({ addOnStore: () => ({ ofOrg: async () => null }) }));

import { load } from './billing';
import { TOP_UPS } from '$lib/credit-ladder';
import { AddOnKind, plansOf } from '$lib/credit-plans';

const buckets = (monthly: number, extra: number) => ({ data: [{ monthly, extra, monthly_ends_at: '2027-01-23T12:00:00.000Z' }], error: null });

const dbWith = (rpc: unknown) => {
  const chain: Record<string, unknown> = { rpc };
  ['select', 'eq', 'in'].forEach((name) => (chain[name] = () => chain));
  chain.maybeSingle = async () => ({ data: world.customer ? { stripe_customer_id: world.customer.id } : null, error: null });
  chain.then = (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null });

  return { from: () => chain, rpc };
};

const run = (rpc: unknown) =>
  load({ request: new Request('https://feega.test/api/v1/me/settings/billing'), parent: async () => ({ org: { id: 'org-1', name: 'Acme', slug: 'acme', role: 'owner' } }), locals: { db: async () => dbWith(rpc) } } as never);

describe('billing page credits', () => {
  it('carries the balance and the packs to the Buy credits control', async () => {
    const data = await run(async () => buckets(0, 840));

    expect(data.credits).toMatchObject({ balance: 840, monthly: 0, extra: 840, packs: TOP_UPS, plan: null });
  });

  it('splits the balance into this month and the extra, and lists the three plans with no compute', async () => {
    const data = await run(async () => buckets(500, 340));

    expect(data.credits).toMatchObject({ balance: 840, monthly: 500, extra: 340, monthlyEndsAt: '2027-01-23T12:00:00.000Z' });
    expect(data.credits?.plans.map((plan) => plan.id)).toEqual(plansOf(AddOnKind.AiCredits).map((plan) => plan.id));
    expect(JSON.stringify(data.credits?.plans)).not.toContain('compute');
  });

  it('offers dollars to a team whose Stripe customer is billed in dollars, even with no Pro and no plan', async () => {
    world.sellable = ['EUR', 'USD'];
    world.customer = { id: 'cus_1', currency: 'USD' };

    const data = await run(async () => buckets(0, 0));
    world.customer = null;
    world.sellable = ['EUR'];

    expect(data.credits?.currency).toBe('usd');
  });

  it('leaves the control out when the balance cannot be read', async () => {
    const data = await run(async () => ({ data: null, error: { message: 'down' } }));

    expect(data.credits).toBeNull();
  });
});
