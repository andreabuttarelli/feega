import { describe, expect, it } from 'vitest';
import { CREDITS_PER_USD_OF_COST, MARKUP_PERCENT, MODEL_PRICES, gatewayIdOf, millicreditsFor, priceOf, type TokenUsage } from './model-prices';
import { MAX_OUTPUT_TOKENS } from './abuse-policy';
import { CONFIRMED_MAX_OUTPUT_TOKENS, CONFIRMED_MODEL_IDS, MODELS_PAGE, PRICING_FETCHED_ON, PRICING_PAGE, PUBLISHED_PRICES } from './model-prices.fixture';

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

  it.each(PUBLISHED_PRICES.filter((row) => CONFIRMED_MODEL_IDS.includes(row.models[0])).flatMap((row) => row.models.map((model) => [model, row] as const)))('%s costs what the page says', (model, row) => {
    const found = priceOf(model)!;

    expect(found).toBeDefined();
    expect({ input: found.input, write5m: found.write5m, write1h: found.write1h, read: found.read, output: found.output }).toEqual({ input: row.input, write5m: row.write5m, write1h: row.write1h, read: row.read, output: row.output });
    expect(found.longPrompt).toEqual(row.longPrompt);
  });

  it('sells only the model ids the models page confirms', () => {
    expect(MODELS_PAGE).toMatch(/^https:\/\/platform\.claude\.com\//);
    expect(MODEL_PRICES.flatMap((row) => row.models).sort()).toEqual([...CONFIRMED_MODEL_IDS].sort());
  });

  it('asks for no more output than the models page allows', () => {
    expect(MAX_OUTPUT_TOKENS).toBeLessThanOrEqual(CONFIRMED_MAX_OUTPUT_TOKENS);
  });
});

describe('model lookup', () => {
  it('finds a dated id, and does not sell a model the page does not confirm', () => {
    expect(priceOf('claude-haiku-5-5-20261001')).toBe(priceOf('claude-haiku-5-5'));
    ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-sonnet-5', 'claude-haiku-4-5'].forEach((id) => expect(priceOf(id)).toBeUndefined());
  });

  it('has no price for a model it does not sell', () => {
    expect(priceOf('gpt-5')).toBeUndefined();
    expect(priceOf('claude-opus-4-1')).toBeUndefined();
    expect(millicreditsFor('gpt-5', { ...NONE, input: 10 })).toBeNull();
  });
});

const marked = (millicredits: number) => Math.ceil(millicredits * (1 + MARKUP_PERCENT / 100) - 1e-9);

describe('what a request costs in credits', () => {
  it('adds the founder markup of 15 percent', () => {
    expect(MARKUP_PERCENT).toBe(15);
  });

  it('is one credit per cent of provider cost plus the markup', () => {
    expect(millicreditsFor('claude-sonnet-5-6', { ...NONE, input: MILLION, output: MILLION })).toBe(marked((2 + 10) * MILLICREDITS_PER_USD));
  });

  it('charges each cache operation at its own column', () => {
    const per = (usage: Partial<TokenUsage>) => millicreditsFor('claude-opus-5-6', { ...NONE, ...usage });

    expect(per({ cacheRead: MILLION })).toBe(marked(0.2 * MILLICREDITS_PER_USD));
    expect(per({ cacheWrite5m: MILLION })).toBe(marked(5 * MILLICREDITS_PER_USD));
    expect(per({ cacheWrite1h: MILLION })).toBe(marked(8 * MILLICREDITS_PER_USD));
  });

  it('uses the long prompt prices of Haiku 5.5 once the prompt passes 100000 tokens, cache included', () => {
    const short = millicreditsFor('claude-haiku-5-5', { ...NONE, input: 100_000, output: MILLION });
    const long = millicreditsFor('claude-haiku-5-5', { ...NONE, input: 1, cacheRead: 100_000, output: MILLION });

    expect(short).toBe(marked((100_000 * 0.1 + MILLION * 0.5) / MICRO_USD_PER_MILLICREDIT));
    expect(long).toBe(marked((1 * 0.5 + 100_000 * 0.05 + MILLION * 2.5) / MICRO_USD_PER_MILLICREDIT));
  });

  it('costs nothing for no tokens and rounds a fraction up', () => {
    expect(millicreditsFor('claude-sonnet-5-6', NONE)).toBe(0);
    expect(millicreditsFor('claude-sonnet-5-6', { ...NONE, input: 1 })).toBe(1);
  });
});

describe('the gateway ids of the sold models', () => {
  it('name each sold model in the gateway catalogue form, with dots', () => {
    expect(MODEL_PRICES.map((row) => row.gateway)).toEqual(['anthropic/claude-opus-5.6', 'anthropic/claude-sonnet-5.6', 'anthropic/claude-haiku-5.5']);
  });

  it('finds the gateway id of a dated or latest alias, and of nothing unsold', () => {
    expect(gatewayIdOf('claude-sonnet-5-6-20261001')).toBe('anthropic/claude-sonnet-5.6');
    expect(gatewayIdOf('claude-haiku-5-5-latest')).toBe('anthropic/claude-haiku-5.5');
    expect(gatewayIdOf('claude-sonnet-5')).toBeUndefined();
  });
});
