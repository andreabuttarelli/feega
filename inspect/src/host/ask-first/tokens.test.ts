import { describe, expect, it } from 'vitest';
import { budgetNote, estimateTokens, tokensText } from './tokens';

describe('the token estimate', () => {
  it('takes the median of past similar runs', () => {
    expect(estimateTokens([10_000, 90_000, 40_000], 30_000)).toBe(40_000);
  });

  it('uses only the latest runs', () => {
    const old = Array.from({ length: 20 }, () => 500_000);
    const recent = Array.from({ length: 10 }, () => 20_000);

    expect(estimateTokens([...old, ...recent], 1)).toBe(20_000);
  });

  it('ignores runs with no token count', () => {
    expect(estimateTokens([0, -5, Number.NaN, 12_000], 30_000)).toBe(12_000);
  });

  it('falls back to the conservative number with no history', () => {
    expect(estimateTokens([], 30_000)).toBe(30_000);
  });
});

describe('how a token count reads', () => {
  it.each([
    [38_200, '40k tokens'],
    [4_400, '4k tokens'],
    [640, '600 tokens'],
    [123_000, '125k tokens'],
    [1_400_000, '1.4M tokens']
  ])('%i reads %s', (count, text) => {
    expect(tokensText(count)).toBe(text);
  });
});

describe('the budget note', () => {
  it('says nothing when the limit is unknown', () => {
    expect(budgetNote(40_000, null)).toBe('');
  });

  it('says nothing when the run is a small share', () => {
    expect(budgetNote(40_000, 2_000_000)).toBe('');
  });

  it('names what is left when the run is a large share', () => {
    expect(budgetNote(40_000, 100_000)).toBe(' That is a big part of the 100k tokens left today.');
  });
});
