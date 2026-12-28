import { describe, expect, it } from 'vitest';
import { frameOf, isSmall, regionLabel } from './compare';

const VIEW = { width: 350, height: 300 };
const PHONE = 390 / 844;
const HEADLINE = { x: 0.05, y: 0.1, w: 0.9, h: 0.16 };
const BUTTON = { x: 0.06, y: 0.2, w: 0.45, h: 0.06 };

describe('frameOf', () => {
  it('shows the whole width when the change is wide', () => {
    expect(frameOf(HEADLINE, VIEW, PHONE).zoom).toBe(1);
  });

  it('zooms in on a small change', () => {
    expect(frameOf(BUTTON, VIEW, PHONE).zoom).toBeGreaterThan(1.5);
  });

  it('never zooms past the limit', () => {
    expect(frameOf({ x: 0.5, y: 0.5, w: 0.01, h: 0.01 }, VIEW, PHONE).zoom).toBeLessThanOrEqual(2.4);
  });

  it('centres on the middle of the change', () => {
    const { focus } = frameOf(BUTTON, VIEW, PHONE);

    expect(focus.x).toBeCloseTo(0.285, 5);
    expect(focus.y).toBeCloseTo(0.23, 5);
  });
});

describe('isSmall', () => {
  it('is true for a button and false for a headline block', () => {
    expect(isSmall(BUTTON)).toBe(true);
    expect(isSmall(HEADLINE)).toBe(false);
  });
});

describe('regionLabel', () => {
  it('says which place of how many', () => {
    expect(regionLabel(1, 3)).toBe('2 of 3');
  });

  it('says nothing for a single place', () => {
    expect(regionLabel(0, 1)).toBeNull();
  });
});
