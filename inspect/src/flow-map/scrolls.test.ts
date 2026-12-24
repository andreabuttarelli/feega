import { describe, expect, it } from 'vitest';
import { ROOM, planScrolls, type Spot } from './scrolls';

const VIEW = 900;
const spot = (y: number, h = 40): Spot => ({ y, h });
const whole = (spot: Spot, top: number) => spot.y >= top && spot.y + spot.h <= top + VIEW;

describe('planScrolls', () => {
  it('needs no picture below the top when nothing leads anywhere', () => {
    expect(planScrolls([], VIEW, 3000)).toEqual([]);
  });

  it('keeps one picture when the only way out is near the top', () => {
    expect(planScrolls([spot(300)], VIEW, 3000)).toEqual([0]);
  });

  it('scrolls to a way out far down and leaves room above it', () => {
    const tops = planScrolls([spot(2400)], VIEW, 3000);

    expect(tops).toHaveLength(1);
    expect(whole(spot(2400), tops[0])).toBe(true);
    expect(2400 - tops[0]).toBeGreaterThanOrEqual(ROOM);
  });

  it('shares one picture between two ways out that are close', () => {
    expect(planScrolls([spot(2000), spot(2300)], VIEW, 3000)).toHaveLength(1);
  });

  it('uses the fewest pictures for 40 cards in a list and cuts none', () => {
    const cards = Array.from({ length: 40 }, (_, index) => spot(500 + index * 120, 100));
    const tops = planScrolls(cards, VIEW, 5600);

    expect(tops.length).toBeLessThanOrEqual(Math.ceil((40 * 120) / (VIEW - 2 * ROOM)) + 1);
    for (const card of cards) {
      expect(tops.some((top) => whole(card, top))).toBe(true);
    }
  });

  it('never goes below the top of the page or past its end', () => {
    const tops = planScrolls([spot(5), spot(2990)], VIEW, 3000);

    expect(Math.min(...tops)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...tops)).toBeLessThanOrEqual(3000 - VIEW);
  });

  it('starts an element taller than the screen at its top', () => {
    const tall = spot(1200, 1500);

    expect(planScrolls([tall], VIEW, 4000)).toEqual([1200 - ROOM]);
  });

  it('orders the pictures from the top of the page down', () => {
    const tops = planScrolls([spot(2500), spot(100), spot(1300)], VIEW, 3000);

    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  });
});
