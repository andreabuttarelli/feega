import { describe, expect, it } from 'vitest';
import { takeOnce } from './take-once';

describe('taking once for a place', () => {
  it('asks again when the page receives its project', () => {
    const take = takeOnce();

    expect(take(null)).toBe(false);
    expect(take('/work/blog')).toBe(true);
    expect(take('/work/blog')).toBe(false);
    expect(take('/work/blog')).toBe(false);
  });

  it('asks again for a different project', () => {
    const take = takeOnce();

    expect(take('/work/blog')).toBe(true);
    expect(take('/work/shop')).toBe(true);
  });
});
