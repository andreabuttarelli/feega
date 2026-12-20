export type TokenUsage = { input: number; output: number; cacheRead: number; cacheWrite: number };

export type ModelPrice = { match: string; input: number; output: number };

const TOKENS_PER_PRICE = 1_000_000;
const CACHE_READ_FACTOR = 0.1;
const CACHE_WRITE_FACTOR = 1.25;

export const MODEL_PRICES: readonly ModelPrice[] = [
  { match: 'haiku', input: 120, output: 600 },
  { match: 'sonnet', input: 360, output: 1800 },
  { match: 'opus', input: 600, output: 3000 }
];

export const priceOf = (model: string): ModelPrice | undefined => MODEL_PRICES.find((row) => model.includes(row.match));

export function creditsFor(model: string, usage: TokenUsage): number | null {
  const price = priceOf(model);
  if (!price) {
    return null;
  }

  const weighted = usage.input * price.input + usage.output * price.output + usage.cacheRead * price.input * CACHE_READ_FACTOR + usage.cacheWrite * price.input * CACHE_WRITE_FACTOR;

  return Math.ceil(weighted / TOKENS_PER_PRICE);
}
