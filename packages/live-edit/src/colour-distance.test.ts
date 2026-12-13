import { describe, expect, it } from 'vitest';
import { NEAR_DELTA, distance } from './colour-distance';

describe('distance between colours', () => {
  it('is zero for the same colour', () => {
    expect(distance('#ffffff', '#ffffff')).toEqual({ delta: 0, alpha: 0 });
  });

  it('puts #fefefe within the near-equal threshold of white', () => {
    expect(distance('#fefefe', '#ffffff').delta).toBeLessThan(NEAR_DELTA);
  });

  it('puts a visibly different grey beyond the threshold', () => {
    expect(distance('#f0f0f0', '#ffffff').delta).toBeGreaterThan(NEAR_DELTA);
  });

  it('keeps alpha apart from the colour difference', () => {
    const half = distance('#ffffff80', '#ffffff');

    expect(half.delta).toBe(0);
    expect(half.alpha).toBeCloseTo(0.5, 1);
  });
});
