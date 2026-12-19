import { pathToFileURL } from 'node:url';

export const PRODUCT_ID = 'feega_pro';
export const PRODUCT_NAME = 'Feega Pro';

const CENTS_PER_UNIT = 100;
const MONTHS_PER_YEAR = 12;
const APP_TAG = 'feega';
export const TAX_CODE = 'txcd_10103001';
export const ELIGIBLE_TAX_CODES = ['txcd_10000000', 'txcd_10010001', 'txcd_10101000', 'txcd_10102000', 'txcd_10102001', 'txcd_10103000', 'txcd_10103001', 'txcd_10103100', 'txcd_10103101', 'txcd_10105001', 'txcd_10105002', 'txcd_10105003', 'txcd_10105004'];
const TAX_EXCLUSIVE = 'exclusive';
const LIVE_FLAG = '--live';
const LIVE_KEY = /^(sk|rk)_live_/;

export const BANDS = [
  { upTo: 3, perMonth: 15 },
  { upTo: 10, perMonth: 13 },
  { upTo: 25, perMonth: 11 },
  { upTo: null, perMonth: 9 }
];

const ANNUAL_PERCENT_PAID = 80;
const PERCENT = 100;

export const CURRENCIES = ['eur', 'usd'];

export const INTERVALS = {
  monthly: { stripe: 'month', centsOf: (perMonth) => perMonth * CENTS_PER_UNIT },
  annual: { stripe: 'year', centsOf: (perMonth) => (perMonth * CENTS_PER_UNIT * MONTHS_PER_YEAR * ANNUAL_PERCENT_PAID) / PERCENT }
};

export const ENV_NAME = {
  'eur/monthly': 'STRIPE_PRICE_CLOUD_MONTHLY',
  'eur/annual': 'STRIPE_PRICE_CLOUD_ANNUAL',
  'usd/monthly': 'STRIPE_PRICE_CLOUD_MONTHLY_USD',
  'usd/annual': 'STRIPE_PRICE_CLOUD_ANNUAL_USD'
};

export const lookupKeyOf = (interval, currency) => `${PRODUCT_ID}_bands_${interval}_${currency}_v2`;

export const CATALOG = CURRENCIES.flatMap((currency) =>
  Object.entries(INTERVALS).map(([interval, { stripe, centsOf }]) => ({
    lookupKey: lookupKeyOf(interval, currency),
    envName: ENV_NAME[`${currency}/${interval}`],
    currency,
    interval: stripe,
    tiers: BANDS.map((band) => ({ up_to: band.upTo ?? 'inf', unit_amount: centsOf(band.perMonth) }))
  }))
);

async function ensureProduct(stripe) {
  try {
    const product = await stripe.products.retrieve(PRODUCT_ID);

    return ELIGIBLE_TAX_CODES.includes(product.tax_code) ? product : await stripe.products.update(PRODUCT_ID, { tax_code: TAX_CODE });
  } catch (e) {
    if (e.code !== 'resource_missing') {
      throw e;
    }

    return stripe.products.create({ id: PRODUCT_ID, name: PRODUCT_NAME, tax_code: TAX_CODE, metadata: { app: APP_TAG } });
  }
}

async function ensurePrice(stripe, product, entry) {
  const { data } = await stripe.prices.list({ lookup_keys: [entry.lookupKey], active: true, limit: 1 });
  if (data[0]) {
    if (data[0].tax_behavior === 'unspecified') {
      await stripe.prices.update(data[0].id, { tax_behavior: TAX_EXCLUSIVE });
    }

    return { id: data[0].id, created: false };
  }

  const price = await stripe.prices.create({
    product: product.id,
    currency: entry.currency,
    billing_scheme: 'tiered',
    tiers_mode: 'graduated',
    tiers: entry.tiers,
    recurring: { interval: entry.interval },
    tax_behavior: TAX_EXCLUSIVE,
    lookup_key: entry.lookupKey,
    metadata: { app: APP_TAG }
  });

  return { id: price.id, created: true };
}

export async function ensurePrices(stripe) {
  const product = await ensureProduct(stripe);
  const results = [];
  for (const entry of CATALOG) {
    results.push({ ...entry, ...(await ensurePrice(stripe, product, entry)) });
  }

  return results;
}

export function refusal(key, args) {
  if (!key) {
    return 'STRIPE_SECRET_KEY is not set';
  }
  if (LIVE_KEY.test(key) && !args.includes(LIVE_FLAG)) {
    return `a live key needs ${LIVE_FLAG}; this script is meant to be run on test first`;
  }

  return null;
}

async function main() {
  const key = process.env.STRIPE_SECRET_KEY;
  const refused = refusal(key, process.argv.slice(2));
  if (refused) {
    console.error(refused);
    process.exit(1);
  }

  const { default: Stripe } = await import('stripe');
  const results = await ensurePrices(new Stripe(key));

  console.log(`mode: ${LIVE_KEY.test(key) ? 'LIVE' : 'test'}`);
  for (const result of results) {
    console.log(`${result.created ? 'created' : 'exists '} ${result.lookupKey} ${result.id}`);
  }
  console.log('\nSet these env vars:');
  for (const result of results) {
    console.log(`${result.envName}=${result.id}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
