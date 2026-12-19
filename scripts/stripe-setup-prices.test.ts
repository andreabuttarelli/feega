import { describe, expect, it } from 'vitest';
import { Currency } from '../packages/pricing/src/currency';
import { CloudInterval } from '../packages/pricing/src/prices';
import { EDITOR_BANDS, unitCents } from '../packages/pricing/src/bands';
import { CATALOG, ELIGIBLE_TAX_CODES, TAX_CODE, ensurePrices, lookupKeyOf, refusal } from './stripe-setup-prices.mjs';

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
