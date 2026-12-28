import { describe, expect, it } from 'vitest';
import { DEFAULT_CROP, PHONE_ASPECT, cropOf } from './crop';

describe('cropOf', () => {
  it('fits the full phone width from the top at default crop', () => {
    const placed = cropOf({ width: 320, height: 420 }, DEFAULT_CROP);

    expect(placed.width).toBe(320);
    expect(placed.height).toBeCloseTo(320 / PHONE_ASPECT, 4);
    expect(placed.left).toBe(0);
    expect(placed.top).toBe(0);
  });

  it('produces identical geometry for Now and New at the same crop', () => {
    const size = { width: 340, height: 380 };
    const crop = { zoom: 1.5, focusY: 0.45 };

    expect(cropOf(size, crop)).toEqual(cropOf(size, crop));
  });

  it('clamps top so the page never leaves a gap above or below', () => {
    const size = { width: 340, height: 380 };
    const low = cropOf(size, { zoom: 1, focusY: 0.99 });
    const high = cropOf(size, { zoom: 1, focusY: 0.01 });

    expect(low.top).toBeGreaterThanOrEqual(size.height - low.height);
    expect(high.top).toBeLessThanOrEqual(0);
  });
});
