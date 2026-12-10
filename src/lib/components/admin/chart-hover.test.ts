import { describe, expect, it } from 'vitest';
import { centerTooltip, nearestIndex, placeTooltip, stepIndex } from './chart-hover';

describe('nearest index', () => {
  const xs = [50, 100, 150, 200];

  it('picks the closest point', () => {
    expect(nearestIndex(xs, 60)).toBe(0);
    expect(nearestIndex(xs, 130)).toBe(2);
    expect(nearestIndex(xs, 126)).toBe(2);
  });

  it('clamps outside the plot', () => {
    expect(nearestIndex(xs, -20)).toBe(0);
    expect(nearestIndex(xs, 900)).toBe(3);
  });

  it('has no point to pick on an empty chart', () => {
    expect(nearestIndex([], 10)).toBeNull();
  });
});

describe('step index', () => {
  it('moves with the arrows and stops at the ends', () => {
    expect(stepIndex(2, 'ArrowRight', 5)).toBe(3);
    expect(stepIndex(2, 'ArrowLeft', 5)).toBe(1);
    expect(stepIndex(4, 'ArrowRight', 5)).toBe(4);
    expect(stepIndex(0, 'ArrowLeft', 5)).toBe(0);
  });

  it('starts at the last point on the left arrow and the first on the right', () => {
    expect(stepIndex(null, 'ArrowLeft', 5)).toBe(4);
    expect(stepIndex(null, 'ArrowRight', 5)).toBe(0);
  });

  it('jumps with Home and End', () => {
    expect(stepIndex(2, 'Home', 5)).toBe(0);
    expect(stepIndex(2, 'End', 5)).toBe(4);
  });

  it('ignores other keys', () => {
    expect(stepIndex(2, 'a', 5)).toBe(2);
  });

  it('has no point to step to on an empty chart', () => {
    expect(stepIndex(null, 'ArrowRight', 0)).toBeNull();
  });
});

describe('tooltip placement', () => {
  const GAP = 12;

  it('sits right of the guide when it fits', () => {
    expect(placeTooltip(100, 150, 600)).toEqual({ left: 100 + GAP, side: 'right' });
  });

  it('flips left at the right edge', () => {
    expect(placeTooltip(560, 150, 600)).toEqual({ left: 560 - GAP - 150, side: 'left' });
  });

  it('never leaves the bounds and never covers the guide when one side has room', () => {
    for (const anchor of [0, 10, 100, 300, 590, 600]) {
      const { left } = placeTooltip(anchor, 150, 600);

      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + 150).toBeLessThanOrEqual(600);
      expect(anchor <= left || anchor >= left + 150).toBe(true);
    }
  });

  it('takes the roomier side on a narrow chart', () => {
    expect(placeTooltip(100, 200, 300)).toEqual({ left: 100, side: 'right' });
    expect(placeTooltip(200, 200, 300).side).toBe('left');
  });
});

describe('centered tooltip', () => {
  it('centers on the anchor', () => {
    expect(centerTooltip(300, 100, 600)).toBe(250);
  });

  it('stays inside the bounds at both edges', () => {
    expect(centerTooltip(10, 100, 600)).toBe(0);
    expect(centerTooltip(590, 100, 600)).toBe(500);
  });
});
