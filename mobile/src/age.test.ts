import { describe, expect, it } from 'vitest';
import { ageOf } from './age';

const NOW = Date.UTC(2027, 2, 9, 10, 0, 0);
const MINUTE_MS = 60_000;

describe('ageOf', () => {
  it('counts from the clock it is given, whatever day it is', () => {
    expect(ageOf(NOW - 3 * MINUTE_MS, NOW)).toBe('3m');
    expect(ageOf(NOW - 5 * 60 * MINUTE_MS, NOW)).toBe('5h');
    expect(ageOf(NOW - 3 * 24 * 60 * MINUTE_MS, NOW)).toBe('3d');
  });

  it('never says 0m for something that just happened', () => {
    expect(ageOf(NOW, NOW)).toBe('1m');
  });
});
