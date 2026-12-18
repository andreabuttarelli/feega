import { describe, expect, it } from 'vitest';
import { isFlat } from './flow-pixels';

const frame = (pixels: number[][]) => Uint8ClampedArray.from(pixels.flatMap(([r, g, b]) => [r, g, b, 255]));

describe('isFlat', () => {
  it('is flat when every pixel is the same colour', () => {
    expect(isFlat(frame(Array.from({ length: 100 }, () => [255, 255, 255])))).toBe(true);
    expect(isFlat(frame(Array.from({ length: 100 }, () => [10, 10, 10])))).toBe(true);
  });

  it('is flat for no pixels at all', () => {
    expect(isFlat(new Uint8ClampedArray())).toBe(true);
  });

  it('is not flat when a page has text on a background', () => {
    const page = Array.from({ length: 100 }, (_, i) => (i % 10 === 0 ? [20, 20, 20] : [255, 255, 255]));

    expect(isFlat(frame(page))).toBe(false);
  });

  it('is flat when the noise is below what an eye sees', () => {
    const page = Array.from({ length: 100 }, (_, i) => (i % 2 === 0 ? [255, 255, 255] : [254, 254, 254]));

    expect(isFlat(frame(page))).toBe(true);
  });
});
