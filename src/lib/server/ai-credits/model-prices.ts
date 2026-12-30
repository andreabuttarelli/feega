export type TokenUsage = { input: number; output: number; cacheRead: number; cacheWrite5m: number; cacheWrite1h: number };

type Rates = { input: number; write5m: number; write1h: number; read: number; output: number };

export type ModelPrice = Rates & { models: string[]; gateway: string; longPrompt?: Rates; longPromptAbove?: number };

export const MARKUP_PERCENT = 15;

export const CREDITS_PER_USD_OF_COST = 100;

const MICRO_USD_PER_USD = 1_000_000;
const MILLICREDITS_PER_CREDIT = 1000;
const PERCENT = 100;
const LONG_PROMPT_TOKENS = 100_000;
const ROUNDING_NOISE = 1e-9;

const MILLICREDITS_PER_MICRO_USD = (CREDITS_PER_USD_OF_COST * MILLICREDITS_PER_CREDIT) / MICRO_USD_PER_USD;

export const MODEL_PRICES: readonly ModelPrice[] = [
  { models: ['claude-opus-5-6'], gateway: 'anthropic/claude-opus-5.6', input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  { models: ['claude-sonnet-5-6'], gateway: 'anthropic/claude-sonnet-5.6', input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  { models: ['claude-haiku-5-5'], gateway: 'anthropic/claude-haiku-5.5', input: 0.1, write5m: 0.125, write1h: 0.2, read: 0.01, output: 0.5, longPrompt: { input: 0.5, write5m: 0.625, write1h: 1, read: 0.05, output: 2.5 } }
];

const escaped = (id: string): string => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isModel = (id: string, model: string): boolean => new RegExp(`^${escaped(id)}(-\\d{8})?(-latest)?$`).test(model);

export const priceOf = (model: string): ModelPrice | undefined => MODEL_PRICES.find((row) => row.models.some((id) => isModel(id, model)));

export const gatewayIdOf = (model: string): string | undefined => priceOf(model)?.gateway;

export const isSold = (model: string): boolean => priceOf(model) !== undefined;

const ratesFor = (price: ModelPrice, usage: TokenUsage): Rates => {
  const prompt = usage.input + usage.cacheRead + usage.cacheWrite5m + usage.cacheWrite1h;

  return price.longPrompt && prompt > (price.longPromptAbove ?? LONG_PROMPT_TOKENS) ? price.longPrompt : price;
};

const markedUp = (microUsd: number): number => {
  const marked = (microUsd * MILLICREDITS_PER_MICRO_USD * (PERCENT + MARKUP_PERCENT)) / PERCENT;

  return Math.max(0, Math.ceil(marked - ROUNDING_NOISE));
};

export const millicreditsOfCost = (usd: number): number => markedUp(usd * MICRO_USD_PER_USD);

export function millicreditsAt(price: ModelPrice, usage: TokenUsage): number {
  const rates = ratesFor(price, usage);
  const microUsd = usage.input * rates.input + usage.output * rates.output + usage.cacheRead * rates.read + usage.cacheWrite5m * rates.write5m + usage.cacheWrite1h * rates.write1h;

  return markedUp(microUsd);
}

export function millicreditsFor(model: string, usage: TokenUsage): number | null {
  const price = priceOf(model);

  return price ? millicreditsAt(price, usage) : null;
}

export const creditsOfMillicredits = (millicredits: number): number => Math.ceil(millicredits / MILLICREDITS_PER_CREDIT);
