import { describe, expect, it } from 'vitest';
import { Currency } from '../packages/pricing/src/currency';
import { CloudInterval } from '../packages/pricing/src/prices';
import { EDITOR_BANDS, unitCents } from '../packages/pricing/src/bands';
import { CATALOG, ELIGIBLE_TAX_CODES, TAX_CODE, ensurePrices, lookupKeyOf, refusal, ADD_ON_CATALOG, AI_SERVICE_TAX_CODE, ensureAddOnPrices } from './stripe-setup-prices.mjs';
import { ADD_ON_PLANS, AddOnKind, Availability } from '../src/lib/credit-plans';

function fakeStripe(existingKeys: string[] = [], existingProduct?: Record<string, unknown>) {
  const created: Record<string, unknown>[] = [];
  const createdProducts: Record<string, unknown>[] = [];
  const productUpdates: Record<string, unknown>[] = [];
  const products = new Map<string, unknown>(existingProduct ? [['feega_pro', existingProduct]] : []);

  return {
    created,
    createdProducts,
    productUpdates,
    products: {
      retrieve: async (id: string) => {
        if (!products.has(id)) {
          throw Object.assign(new Error('missing'), { code: 'resource_missing' });
        }
        return products.get(id);
      },
      create: async (params: { id: string }) => {
        products.set(params.id, params);
        createdProducts.push(params);
        return params;
      },
      update: async (id: string, params: Record<string, unknown>) => {
        productUpdates.push(params);
        return { id, ...params };
      }
    },
    prices: {
      list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({ data: existingKeys.includes(lookup_keys[0]) ? [{ id: `price_old_${lookup_keys[0]}`, tax_behavior: 'exclusive' }] : [] }),
      create: async (params: Record<string, unknown>) => {
        created.push(params);
        return { id: `price_new_${params.lookup_key}` };
      }
    }
  };
}

describe('the prices the setup script creates', () => {
  it('are graduated tiers that match the editor bands of the app, in both currencies and both intervals', () => {
    for (const currency of Object.values(Currency)) {
      for (const interval of Object.values(CloudInterval)) {
        const entry = CATALOG.find((item) => item.lookupKey === lookupKeyOf(interval, currency.toLowerCase()));

        expect(entry?.tiers).toEqual(EDITOR_BANDS.map((band) => ({ up_to: Number.isFinite(band.last) ? band.last : 'inf', unit_amount: unitCents(band, interval) })));
      }
    }
  });

  it('are four, each with its own lookup key and env var', () => {
    expect(new Set(CATALOG.map((entry) => entry.lookupKey)).size).toBe(4);
    expect(CATALOG.map((entry) => entry.envName).sort()).toEqual(['STRIPE_PRICE_CLOUD_ANNUAL', 'STRIPE_PRICE_CLOUD_ANNUAL_USD', 'STRIPE_PRICE_CLOUD_MONTHLY', 'STRIPE_PRICE_CLOUD_MONTHLY_USD']);
  });

  it('are created tax exclusive on a product that has a tax code', async () => {
    const stripe = fakeStripe();

    await ensurePrices(stripe);

    expect(stripe.created.every((params) => params.tax_behavior === 'exclusive')).toBe(true);
    expect(stripe.createdProducts[0]).toMatchObject({ tax_code: expect.stringMatching(/^txcd_/) });
  });

  it('use a product tax code that Managed Payments accepts', () => {
    expect(ELIGIBLE_TAX_CODES).toContain(TAX_CODE);
  });

  it('move an existing product with an ineligible tax code to the eligible one', async () => {
    const stripe = fakeStripe([], { id: 'feega_pro', tax_code: 'txcd_99999999' });

    await ensurePrices(stripe);

    expect(stripe.productUpdates).toEqual([{ tax_code: TAX_CODE }]);
  });

  it('leave an existing product that already has an eligible tax code alone', async () => {
    const stripe = fakeStripe([], { id: 'feega_pro', tax_code: 'txcd_10103000' });

    await ensurePrices(stripe);

    expect(stripe.productUpdates).toEqual([]);
  });

  it('are created graduated, so Stripe charges each editor at the price of its own band', async () => {
    const stripe = fakeStripe();

    await ensurePrices(stripe);

    expect(stripe.created.every((params) => params.billing_scheme === 'tiered' && params.tiers_mode === 'graduated')).toBe(true);
  });
});

describe('stripe-setup-prices', () => {
  it('creates every missing price on the first run', async () => {
    const stripe = fakeStripe();

    const results = await ensurePrices(stripe);

    expect(stripe.created).toHaveLength(4);
    expect(results.every((result) => result.created)).toBe(true);
  });

  it('a second run creates nothing and returns the ids that exist', async () => {
    const stripe = fakeStripe(CATALOG.map((entry) => entry.lookupKey));

    const results = await ensurePrices(stripe);

    expect(stripe.created).toEqual([]);
    expect(results.map((result) => result.id)).toEqual(CATALOG.map((entry) => `price_old_${entry.lookupKey}`));
  });

  it('creates only the price that is missing', async () => {
    const stripe = fakeStripe(CATALOG.slice(1).map((entry) => entry.lookupKey));

    await ensurePrices(stripe);

    expect(stripe.created.map((params) => params.lookup_key)).toEqual([CATALOG[0].lookupKey]);
  });

  it('refuses a live key unless the live flag is given', () => {
    expect(refusal('sk_live_abc', [])).toContain('--live');
    expect(refusal('rk_live_abc', [])).toContain('--live');
    expect(refusal('sk_live_abc', ['--live'])).toBeNull();
    expect(refusal('sk_test_abc', [])).toBeNull();
    expect(refusal(undefined, [])).toContain('not set');
  });
});

describe('the lookup keys', () => {
  it('carry the v2 suffix, since Stripe prices are immutable', () => {
    expect(CATALOG.every((entry) => entry.lookupKey.endsWith('_v2'))).toBe(true);
  });

  it('start the first tier at 1500 cents a month', () => {
    const monthly = CATALOG.find((entry) => entry.lookupKey === lookupKeyOf('monthly', 'eur'));

    expect(monthly?.tiers).toEqual([
      { up_to: 3, unit_amount: 1500 },
      { up_to: 10, unit_amount: 1300 },
      { up_to: 25, unit_amount: 1100 },
      { up_to: 'inf', unit_amount: 900 }
    ]);
  });
});

describe('the add-on prices the setup script creates', () => {
  const ENTRIES = Object.values(Currency).length * ADD_ON_PLANS.length;

  it('mirror the plan table of the app, same lookup keys, same price in both currencies', () => {
    const expected = ADD_ON_PLANS.flatMap((plan) => [plan.lookupKeys.eur, plan.lookupKeys.usd]).sort();

    expect(ADD_ON_CATALOG.map((entry: { lookupKey: string }) => entry.lookupKey).sort()).toEqual(expected);
    expect(ADD_ON_CATALOG).toHaveLength(ENTRIES);
    for (const plan of ADD_ON_PLANS) {
      const prices = ADD_ON_CATALOG.filter((entry: { lookupKey: string }) => [plan.lookupKeys.eur, plan.lookupKeys.usd].includes(entry.lookupKey));

      expect(prices.map((entry: { cents: number }) => entry.cents)).toEqual([plan.price * 100, plan.price * 100]);
    }
  });

  it('use an AI services tax code that Managed Payments accepts', () => {
    expect(ELIGIBLE_TAX_CODES).toContain(AI_SERVICE_TAX_CODE);
  });

  it('create monthly, tax exclusive prices on their own product, with monthly_credits and never credits', async () => {
    const stripe = fakeStripe();

    await ensureAddOnPrices(stripe, { comingSoon: false });

    const created = stripe.created as { recurring: { interval: string }; tax_behavior: string; product: string; metadata: Record<string, string>; lookup_key: string }[];
    expect(created).toHaveLength(Object.values(Currency).length * ADD_ON_PLANS.filter((plan) => plan.kind === AddOnKind.AiCredits).length);
    expect(created.every((params) => params.recurring.interval === 'month' && params.tax_behavior === 'exclusive' && params.product === 'feega_ai_credits')).toBe(true);
    expect(created.every((params) => 'monthly_credits' in params.metadata && !('credits' in params.metadata))).toBe(true);
    expect(stripe.createdProducts[0]).toMatchObject({ id: 'feega_ai_credits', tax_code: AI_SERVICE_TAX_CODE });
  });

  it('leave compute out unless asked, and then give it no credits and no hours', async () => {
    const without = fakeStripe();
    await ensureAddOnPrices(without, { comingSoon: false });
    expect(without.created.some((params) => String(params.lookup_key).startsWith('feega_compute_'))).toBe(false);

    const withSoon = fakeStripe();
    await ensureAddOnPrices(withSoon, { comingSoon: true });
    const compute = withSoon.created.filter((params) => String(params.lookup_key).startsWith('feega_compute_')) as { metadata: Record<string, string> }[];
    expect(compute).toHaveLength(Object.values(Currency).length * ADD_ON_PLANS.filter((plan) => plan.availability === Availability.ComingSoon).length);
    expect(compute.every((params) => !('credits' in params.metadata) && !('monthly_credits' in params.metadata) && !('hours' in params.metadata))).toBe(true);
  });

  it('do not create a price that already exists', async () => {
    const stripe = fakeStripe(ADD_ON_PLANS.flatMap((plan) => [plan.lookupKeys.eur, plan.lookupKeys.usd]));

    await ensureAddOnPrices(stripe, { comingSoon: true });

    expect(stripe.created).toEqual([]);
  });
});
