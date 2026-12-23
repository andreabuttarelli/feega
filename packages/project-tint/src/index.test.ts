import { describe, expect, it } from 'vitest';
import { tintOf } from './index';

describe('tintOf', () => {
  it('gives the same tint to the same name', () => {
    expect(tintOf('bakery')).toEqual(tintOf('bakery'));
  });

  it('spreads names over several tints', () => {
    const names = ['leads', 'bakery', 'portfolio', 'landing', 'shop', 'blog', 'docs', 'admin'];

    expect(new Set(names.map((name) => tintOf(name).background)).size).toBeGreaterThanOrEqual(4);
  });
});
