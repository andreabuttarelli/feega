import { describe, expect, it } from 'vitest';
import { ssimOf, type Luma } from './ssim';

const flat = (width: number, height: number, value: number): Luma => ({ width, height, pixels: new Uint8Array(width * height).fill(value) });

const stripes = (width: number, height: number, period: number): Luma => {
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      pixels[y * width + x] = Math.floor(x / period) % 2 ? 255 : 0;
    }
  }

  return { width, height, pixels };
};

describe('ssimOf', () => {
  it('is 1 for identical images', () => {
    expect(ssimOf(stripes(64, 64, 4), stripes(64, 64, 4))).toBeCloseTo(1, 5);
  });

  it('is low for structurally different images', () => {
    expect(ssimOf(stripes(64, 64, 4), flat(64, 64, 128))).toBeLessThan(0.1);
  });

  it('falls when a taller image carries content the shorter one lacks', () => {
    const tall = stripes(64, 128, 4);
    const short = { width: 64, height: 64, pixels: tall.pixels.slice(0, 64 * 64) };

    expect(ssimOf(tall, short)).toBeLessThan(0.6);
  });

  it('pads the shorter image with white', () => {
    expect(ssimOf(flat(64, 128, 255), flat(64, 64, 255))).toBeCloseTo(1, 5);
  });
});
