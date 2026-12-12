import { describe, expect, it } from 'vitest';
import { randomSeed } from './persona';

describe('randomSeed', () => {
  it('gives a different non-empty seed each time', () => {
    const seeds = new Set(Array.from({ length: 20 }, randomSeed));

    expect(seeds.size).toBeGreaterThan(1);
    expect([...seeds].every((s) => s.length > 0)).toBe(true);
  });
});
