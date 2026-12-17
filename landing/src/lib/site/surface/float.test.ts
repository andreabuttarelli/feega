import { describe, expect, it } from 'vitest';
import { floatDelaySeconds, floatOpacity, floatSeconds } from './float';

const LOOP_ITEMS = [0, 1, 2, 3, 4, 5, 6];

describe('float motion', () => {
  it('moves far items slower and dimmer than near ones', () => {
    expect(floatSeconds(1)).toBeGreaterThan(floatSeconds(0));
    expect(floatOpacity(1)).toBeLessThan(floatOpacity(0));
  });

  it('starts every item at a different point of the loop', () => {
    const delays = LOOP_ITEMS.map(floatDelaySeconds);
    expect(new Set(delays).size).toBe(delays.length);
  });
});
