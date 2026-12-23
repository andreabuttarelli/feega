import type { ModelPrice } from './model-prices';

export const PRICE_JUMP = 2;

const CATALOGUE_URL = 'https://ai-gateway.vercel.sh/v1/models';
const REFRESH_MS = 30 * 60 * 1000;
const TOKENS_PER_MILLION = 1_000_000;

type Tier = { cost: string; min: number; max?: number };

type Pricing = {
  input?: string;
  output?: string;
  input_cache_read?: string;
  input_cache_write?: string;
  input_tiers?: Tier[];
  output_tiers?: Tier[];
  input_cache_read_tiers?: Tier[];
  input_cache_write_tiers?: Tier[];
};

export type GatewayEntry = { id: string; pricing?: Pricing };

type Rated = Omit<ModelPrice, 'models' | 'gateway'>;

const perMillion = (cost: string | undefined): number | null => {
  const value = cost === undefined ? NaN : Number(cost) * TOKENS_PER_MILLION;

  return Number.isFinite(value) ? Number(value.toPrecision(10)) : null;
};

const longTierOf = (tiers: Tier[] | undefined): Tier | undefined => tiers?.find((tier) => tier.min > 0);

function ratesAt(pricing: Pricing, tier: 'base' | 'long'): Omit<Rated, 'longPrompt' | 'longPromptAbove'> | null {
  const pick = (base: string | undefined, tiers: Tier[] | undefined) => (tier === 'long' ? longTierOf(tiers)?.cost ?? base : base);
  const input = perMillion(pick(pricing.input, pricing.input_tiers));
  const output = perMillion(pick(pricing.output, pricing.output_tiers));
  const read = perMillion(pick(pricing.input_cache_read, pricing.input_cache_read_tiers)) ?? input;
  const write = perMillion(pick(pricing.input_cache_write, pricing.input_cache_write_tiers)) ?? input;
  if (!input || !output || input <= 0 || output <= 0 || read === null || write === null) {
    return null;
  }

  return { input, write5m: write, write1h: write, read, output };
}

export function ratesOf(entry: GatewayEntry): Rated | null {
  const pricing = entry.pricing;
  const base = pricing && ratesAt(pricing, 'base');
  if (!pricing || !base) {
    return null;
  }

  const boundary = longTierOf(pricing.input_tiers)?.min;
  const long = boundary === undefined ? null : ratesAt(pricing, 'long');

  return long && boundary !== undefined ? { ...base, longPromptAbove: boundary - 1, longPrompt: long } : base;
}

const jumped = (before: Rated, after: Rated): boolean =>
  (['input', 'output', 'read'] as const).some((name) => {
    const ratio = after[name] / before[name];

    return ratio > PRICE_JUMP || ratio < 1 / PRICE_JUMP;
  });

export type BookDeps = { send: typeof fetch; ids: readonly string[]; now: () => number; url?: string };

export function priceBook({ send, ids, now, url = CATALOGUE_URL }: BookDeps) {
  const lastGood = new Map<string, Rated>();
  let selling = new Map<string, Rated>();
  let readAt: number | null = null;

  async function refresh(): Promise<void> {
    const entries = await send(url)
      .then((reply) => (reply.ok ? (reply.json() as Promise<{ data: GatewayEntry[] }>) : null))
      .then((body) => body?.data ?? null)
      .catch(() => null);
    if (!entries) {
      return;
    }

    readAt = now();
    const next = new Map<string, Rated>();
    for (const id of ids) {
      const rates = ratesOf(entries.find((entry) => entry.id === id) ?? { id });
      const before = lastGood.get(id);
      if (!rates || (before && jumped(before, rates))) {
        continue;
      }

      lastGood.set(id, rates);
      next.set(id, rates);
    }
    selling = next;
  }

  async function priceOf(id: string): Promise<ModelPrice | undefined> {
    if (readAt === null || now() - readAt >= REFRESH_MS) {
      await refresh();
    }

    const rates = selling.get(id);

    return rates && { ...rates, models: [id], gateway: id };
  }

  return { priceOf };
}
