import { describe, expect, it } from 'vitest';
import { diffPixels, type Raster } from './pixel-diff';

const raster = (width: number, height: number, rgba: number[]): Raster => ({ width, height, data: new Uint8ClampedArray(rgba) });

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];

describe('diffPixels', () => {
  it('finds nothing when two pictures are the same', () => {
    const same = raster(2, 1, [...WHITE, ...BLACK]);

    expect(diffPixels(same, same)).toMatchObject({ changed: 0, share: 0 });
  });

  it('marks the pixel that differs and reports its share', () => {
    const out = diffPixels(raster(2, 1, [...WHITE, ...WHITE]), raster(2, 1, [...WHITE, ...BLACK]));

    expect(out.changed).toBe(1);
    expect(out.share).toBe(0.5);
    expect([...out.overlay.data.slice(4, 8)]).toEqual([255, 0, 64, 255]);
  });

  it('ignores differences under the tolerance', () => {
    const out = diffPixels(raster(1, 1, [100, 100, 100, 255]), raster(1, 1, [103, 100, 100, 255]));

    expect(out.changed).toBe(0);
  });

  it('counts the area one picture lacks as changed', () => {
    const out = diffPixels(raster(1, 1, WHITE), raster(1, 2, [...WHITE, ...WHITE]));

    expect(out.overlay.height).toBe(2);
    expect(out.changed).toBe(1);
  });
});
