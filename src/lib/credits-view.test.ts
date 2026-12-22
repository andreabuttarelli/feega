import { describe, expect, it } from 'vitest';
import { TOP_UPS } from './credit-ladder';
import { AddOnKind, plansOf } from './credit-plans';
import { RECOMMENDED_PLAN_PRICE, daysUntil, perThousand, smallEdits, usageOf } from './credits-view';

describe('what a plan buys, in small edits', () => {
  it('counts about 790 small edits for 2,000 credits, rounded to ten', () => {
    expect(smallEdits(2000)).toBe(790);
    expect(smallEdits(5000)).toBe(1980);
    expect(smallEdits(10000)).toBe(3950);
  });
});

describe('the price of 1,000 credits', () => {
  it('is 10 on every plan and about 16.67 on every top-up', () => {
    for (const plan of plansOf(AddOnKind.AiCredits)) {
      expect(perThousand(plan.price, plan.credits)).toBe(10);
    }
    for (const pack of TOP_UPS) {
      expect(perThousand(pack.price, pack.credits)).toBeCloseTo(16.67, 2);
    }
  });
});

describe('the usage of the month', () => {
  it('splits the plan credits into used and left, never below zero or past the plan', () => {
    expect(usageOf(5000, 3100)).toEqual({ used: 1900, left: 3100, usedPercent: 38 });
    expect(usageOf(5000, 6000)).toEqual({ used: 0, left: 5000, usedPercent: 0 });
    expect(usageOf(5000, 0)).toEqual({ used: 5000, left: 0, usedPercent: 100 });
  });
});

describe('days until the renewal', () => {
  it('counts whole days, today at zero', () => {
    const now = new Date('2027-01-01T10:00:00.000Z');

    expect(daysUntil('2027-01-23T12:00:00.000Z', now)).toBe(22);
    expect(daysUntil('2026-12-01T00:00:00.000Z', now)).toBe(0);
    expect(daysUntil(null, now)).toBeNull();
  });

  it('recommends the middle plan', () => {
    expect(RECOMMENDED_PLAN_PRICE).toBe(50);
  });
});
