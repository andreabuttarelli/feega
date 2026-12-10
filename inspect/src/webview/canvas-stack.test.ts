import { describe, expect, it } from 'vitest';
import { LAYER_MAX, arrivalOrder, layerOf } from './canvas-stack';

describe('layerOf', () => {
  it('the newest notice sits in front, untouched', () => {
    expect(layerOf(0, false)).toEqual({ y: 0, scale: 1, visible: true });
  });

  it('older notices sit a few pixels higher and smaller', () => {
    const one = layerOf(1, false);
    const two = layerOf(2, false);

    expect(one.y).toBeLessThan(0);
    expect(one.y).toBeGreaterThan(-12);
    expect(one.scale).toBeLessThan(1);
    expect(two.y).toBeLessThan(one.y);
    expect(two.scale).toBeLessThan(one.scale);
  });

  it('hides notices past the visible layers', () => {
    expect(layerOf(LAYER_MAX - 1, false).visible).toBe(true);
    expect(layerOf(LAYER_MAX, false).visible).toBe(false);
  });

  it('expanded, every notice is flat and visible', () => {
    expect(layerOf(LAYER_MAX + 2, true)).toEqual({ y: 0, scale: 1, visible: true });
  });
});

describe('arrivalOrder', () => {
  it('appends a new notice after the ones already shown', () => {
    expect(arrivalOrder(['a'], ['a', 'b'])).toEqual(['a', 'b']);
  });

  it('keeps arrival order whatever the order of the presence list', () => {
    expect(arrivalOrder(['b', 'a'], ['a', 'b'])).toEqual(['b', 'a']);
  });

  it('drops a notice that went away', () => {
    expect(arrivalOrder(['a', 'b'], ['b'])).toEqual(['b']);
  });
});
