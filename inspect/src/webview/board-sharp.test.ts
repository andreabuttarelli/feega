import { describe, expect, it } from 'vitest';
import { MAX_SHOT_PIXELS, needsRetake, sharpScaleOf } from './board-sharp';

describe('the density of a picture at rest', () => {
  it('follows the zoom and the screen density, rounded up', () => {
    expect(sharpScaleOf({ zoom: 1, density: 2, width: 400, height: 300 })).toBe(2);
    expect(sharpScaleOf({ zoom: 2, density: 2, width: 400, height: 300 })).toBe(4);
    expect(sharpScaleOf({ zoom: 0.25, density: 1, width: 400, height: 300 })).toBe(1);
    expect(sharpScaleOf({ zoom: 1.3, density: 1, width: 400, height: 300 })).toBe(2);
  });

  it('never goes over four, nor over what a large area can hold', () => {
    expect(sharpScaleOf({ zoom: 8, density: 2, width: 400, height: 300 })).toBe(4);
    const big = sharpScaleOf({ zoom: 4, density: 2, width: 1280, height: 4000 });

    expect(1280 * 4000 * big * big).toBeLessThanOrEqual(MAX_SHOT_PIXELS);
    expect(big).toBeGreaterThanOrEqual(1);
  });
});

describe('when a picture must be taken again', () => {
  const taken = { scale: 2, width: 400, height: 300 };

  it('after the item changed size', () => {
    expect(needsRetake(taken, { scale: 2, width: 800, height: 300 })).toBe(true);
  });

  it('when the zoom now asks for a denser picture', () => {
    expect(needsRetake(taken, { scale: 4, width: 400, height: 300 })).toBe(true);
  });

  it('not for a lower density, nor when nothing changed', () => {
    expect(needsRetake(taken, { scale: 1, width: 400, height: 300 })).toBe(false);
    expect(needsRetake(taken, taken)).toBe(false);
  });
});
