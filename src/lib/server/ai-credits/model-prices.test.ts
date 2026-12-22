import { describe, expect, it } from 'vitest';
import { CREDITS_PER_USD_OF_COST, MARKUP_PERCENT, MODEL_PRICES, millicreditsFor, priceOf, type TokenUsage } from './model-prices';
import { PRICING_FETCHED_ON, PRICING_PAGE, PUBLISHED_PRICES } from './model-prices.fixture';

const NONE: TokenUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 };
const MILLION = 1_000_000;
const MILLICREDITS_PER_CREDIT = 1000;
const MICRO_USD_PER_MILLICREDIT = 10;
const MILLICREDITS_PER_USD = CREDITS_PER_USD_OF_COST * MILLICREDITS_PER_CREDIT;

describe('model prices against the published page', () => {
  it('names where and when the prices were read', () => {
    expect(PRICING_PAGE).toMatch(/^https:\/\/platform\.claude\.com\//);
    expect(PRICING_FETCHED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each(PUBLISHED_PRICES.flatMap((row) => row.models.map((model) => [model, row] as const)))('%s costs what the page says', (model, row) => {
    const found = priceOf(model)!;

    expect(found).toBeDefined();
    expect({ input: found.input, write5m: found.write5m, write1h: found.write1h, read: found.read, output: found.output }).toEqual({ input: row.input, write5m: row.write5m, write1h: row.write1h, read: row.read, output: row.output });
    expect(found.longPrompt).toEqual(row.longPrompt);
  });

  it('sells exactly the models of the page it was read from', () => {
    expect(MODEL_PRICES.flatMap((row) => row.models).sort()).toEqual(PUBLISHED_PRICES.flatMap((row) => row.models).sort());
  });
});

describe('model lookup', () => {
  it('finds a dated id, and keeps sonnet 5 apart from sonnet 5.6', () => {
    expect(priceOf('claude-sonnet-5-20261001')).toBe(priceOf('claude-sonnet-5'));
    expect(priceOf('claude-sonnet-5-6')).not.toBe(priceOf('claude-sonnet-5'));
    expect(priceOf('claude-haiku-4-5-20251001')).toBe(priceOf('claude-haiku-4-5'));
  });

  it('has no price for a model it does not sell', () => {
    expect(priceOf('gpt-5')).toBeUndefined();
    expect(priceOf('claude-opus-4-1')).toBeUndefined();
    expect(millicreditsFor('gpt-5', { ...NONE, input: 10 })).toBeNull();
  });
});

describe('what a request costs in credits', () => {
  it('has no markup until the founder sets one', () => {
    expect(MARKUP_PERCENT).toBe(0);
  });

  it('is one credit per cent of provider cost with no markup', () => {
    expect(millicreditsFor('claude-sonnet-5-6', { ...NONE, input: MILLION, output: MILLION })).toBe((2 + 10) * MILLICREDITS_PER_USD);
  });

  it('charges each cache operation at its own column', () => {
    const per = (usage: Partial<TokenUsage>) => millicreditsFor('claude-opus-5-6', { ...NONE, ...usage });

    expect(per({ cacheRead: MILLION })).toBe(0.2 * MILLICREDITS_PER_USD);
    expect(per({ cacheWrite5m: MILLION })).toBe(5 * MILLICREDITS_PER_USD);
    expect(per({ cacheWrite1h: MILLION })).toBe(8 * MILLICREDITS_PER_USD);
  });

  it('uses the long prompt prices of Haiku 5.5 once the prompt passes 100000 tokens, cache included', () => {
    const short = millicreditsFor('claude-haiku-5-5', { ...NONE, input: 100_000, output: MILLION });
    const long = millicreditsFor('claude-haiku-5-5', { ...NONE, input: 1, cacheRead: 100_000, output: MILLION });

    expect(short).toBe(Math.ceil((100_000 * 0.1 + MILLION * 0.5) / MICRO_USD_PER_MILLICREDIT));
    expect(long).toBe(Math.ceil((1 * 0.5 + 100_000 * 0.05 + MILLION * 2.5) / MICRO_USD_PER_MILLICREDIT));
  });

  it('costs nothing for no tokens and rounds a fraction up', () => {
    expect(millicreditsFor('claude-sonnet-5-6', NONE)).toBe(0);
    expect(millicreditsFor('claude-sonnet-5-6', { ...NONE, input: 1 })).toBe(1);
  });
});
