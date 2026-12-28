import { describe, expect, it } from 'vitest';
import { Snap } from './snap';
import { snappedDrag } from './spacing-bars';

const STEPS = [0, 4, 8, 12, 16, 24].map((px) => ({ px, name: String(px / 4) }));

describe('snappedDrag', () => {
  it('lands on the nearest step of the scale', () => {
    expect(snappedDrag(15, STEPS, Snap.On)).toEqual({ px: 16, step: STEPS[4] });
  });

  it('keeps the free value with the modifier held', () => {
    expect(snappedDrag(15, STEPS, Snap.Off)).toEqual({ px: 15, step: null });
  });

  it('snaps a negative margin by its magnitude', () => {
    expect(snappedDrag(-15, STEPS, Snap.On)).toEqual({ px: -16, step: STEPS[4] });
  });

  it('leaves a value far from any step alone', () => {
    expect(snappedDrag(20, STEPS, Snap.On).step).toBeNull();
  });

  it('is free when the project has no scale', () => {
    expect(snappedDrag(15, null, Snap.On)).toEqual({ px: 15, step: null });
  });
});
