import { describe, expect, it } from 'vitest';
import { PIXEL_PALETTE, pixelShade } from './pixel-field';

describe('pixel field', () => {
  it('goes from dark at the top to the light end of the gradient at the bottom', () => {
    expect(pixelShade(0, 0, 100, 60, 0)).toBe(0);
    expect(pixelShade(50, 59, 100, 60, 0)).toBeGreaterThanOrEqual(PIXEL_PALETTE.length - 2);
  });

  it('always picks a palette colour', () => {
    for (let x = 0; x < 40; x++) {
      const shade = pixelShade(x, x, 40, 40, x);
      expect(PIXEL_PALETTE[shade]).toBeDefined();
    }
  });
});
