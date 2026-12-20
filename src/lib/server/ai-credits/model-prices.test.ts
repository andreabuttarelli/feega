import { describe, expect, it } from 'vitest';
import { creditsFor, MODEL_PRICES, priceOf } from './model-prices';

const NO_CACHE = { cacheRead: 0, cacheWrite: 0 };

describe('model prices', () => {
  it('prices every listed family above zero', () => {
    for (const row of MODEL_PRICES) {
      expect(row.input).toBeGreaterThan(0);
      expect(row.output).toBeGreaterThan(0);
    }
  });

  it('finds the price of a dated model id', () => {
    expect(priceOf('claude-sonnet-4-5-20250929')).toBe(MODEL_PRICES.find((row) => row.match === 'sonnet'));
  });

  it('has no price for a model it does not sell', () => {
    expect(priceOf('gpt-5')).toBeUndefined();
    expect(creditsFor('gpt-5', { input: 10, output: 10, ...NO_CACHE })).toBeNull();
  });

  it('charges input and output at their own rates, rounded up', () => {
    const sonnet = MODEL_PRICES.find((row) => row.match === 'sonnet')!;
    const usage = { input: 1_000_000, output: 1_000_000, ...NO_CACHE };

    expect(creditsFor('claude-sonnet-4-5', usage)).toBe(sonnet.input + sonnet.output);
    expect(creditsFor('claude-sonnet-4-5', { input: 1, output: 0, ...NO_CACHE })).toBe(1);
  });

  it('charges nothing for a request that used no tokens', () => {
    expect(creditsFor('claude-sonnet-4-5', { input: 0, output: 0, ...NO_CACHE })).toBe(0);
  });

  it('reads cached input cheaper than fresh input and writes it dearer', () => {
    const fresh = creditsFor('claude-opus-4-5', { input: 1_000_000, output: 0, ...NO_CACHE })!;
    const read = creditsFor('claude-opus-4-5', { input: 0, output: 0, cacheRead: 1_000_000, cacheWrite: 0 })!;
    const write = creditsFor('claude-opus-4-5', { input: 0, output: 0, cacheRead: 0, cacheWrite: 1_000_000 })!;

    expect(read).toBeLessThan(fresh);
    expect(write).toBeGreaterThan(fresh);
  });
});
