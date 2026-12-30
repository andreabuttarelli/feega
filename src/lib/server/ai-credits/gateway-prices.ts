import type { ModelPrice } from './model-prices';

export const PRICE_JUMP = 2;

export const CATALOGUE_URL = 'https://ai-gateway.vercel.sh/v1/models';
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

type HostPricing = { prompt?: string; completion?: string; input_cache_read?: string; input_cache_write?: string };

export type HostEntry = { provider_name: string; pricing?: HostPricing };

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

const FREE_RATES: Rated = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0 };

const costsNothing = ({ pricing }: GatewayEntry): boolean => [pricing?.input, pricing?.output].every((cost) => perMillion(cost) === 0);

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

const RATE_NAMES = ['input', 'write5m', 'write1h', 'read', 'output'] as const;

const atLeast = (rates: Rated, floor: Rated): Rated => ({ ...rates, ...Object.fromEntries(RATE_NAMES.map((name) => [name, Math.max(rates[name], floor[name])])) });

const hostRates = ({ pricing = {} }: HostEntry): Rated | null =>
  ratesAt({ input: pricing.prompt, output: pricing.completion, input_cache_read: pricing.input_cache_read, input_cache_write: pricing.input_cache_write }, 'base');

export type BookDeps = { send: typeof fetch; ids: readonly string[]; free?: readonly string[]; hosts?: Record<string, readonly string[]>; now: () => number; url?: string };

export function priceBook({ send, ids, free = [], hosts = {}, now, url = CATALOGUE_URL }: BookDeps) {
  const lastGood = new Map<string, Rated>();
  let selling = new Map<string, Rated>();
  let readAt: number | null = null;

  const read = <T>(from: string): Promise<T | null> =>
    send(from)
      .then((reply) => (reply.ok ? (reply.json() as Promise<{ data: T }>) : null))
      .then((body) => body?.data ?? null)
      .catch(() => null);

  async function coveringHosts(id: string, listed: Rated): Promise<Rated | null> {
    const allowed = hosts[id];
    if (!allowed || allowed.length < 2) {
      return listed;
    }

    const found = await read<{ endpoints: HostEntry[] }>(`${url}/${id}/endpoints`);
    const priced = (found?.endpoints ?? []).filter((host) => allowed.includes(host.provider_name)).flatMap((host) => hostRates(host) ?? []);

    return priced.length ? priced.reduce(atLeast, listed) : null;
  }

  async function sellable(id: string, entries: GatewayEntry[]): Promise<Rated | null> {
    const entry = entries.find((candidate) => candidate.id === id) ?? { id };
    if (free.includes(id)) {
      return costsNothing(entry) ? FREE_RATES : null;
    }

    const listed = ratesOf(entry);
    if (!listed) {
      return null;
    }

    const rates = await coveringHosts(id, listed);
    const before = lastGood.get(id);
    if (!rates) {
      return before ?? null;
    }

    return before && jumped(before, rates) ? null : rates;
  }

  async function refresh(): Promise<void> {
    const entries = await read<GatewayEntry[]>(url);
    if (!entries) {
      return;
    }

    readAt = now();
    const priced = await Promise.all(ids.map(async (id) => [id, await sellable(id, entries)] as const));
    selling = new Map(priced.flatMap(([id, rates]) => (rates ? [[id, rates] as const] : [])));
    selling.forEach((rates, id) => lastGood.set(id, rates));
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
