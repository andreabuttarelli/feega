import { describe, expect, it } from 'vitest';
import { CARD_GAP_PX, CARD_MARGIN_PX, CardSide, placeCard } from './float-card';

const VIEW = { x: 0, y: 0, width: 1000, height: 800 };
const CARD = { width: 230, height: 200 };
const dot = (x: number, y: number) => ({ x, y, width: 18, height: 18 });

describe('placeCard', () => {
  it('opens below the badge, aligned to its left edge', () => {
    const spot = placeCard({ anchor: dot(100, 100), card: CARD, view: VIEW });

    expect(spot).toMatchObject({ left: 100, top: 100 + 18 + CARD_GAP_PX, side: CardSide.Below, maxHeight: 200 });
  });

  it('flips left when the right edge has no room', () => {
    const spot = placeCard({ anchor: dot(960, 100), card: CARD, view: VIEW });

    expect(spot.left).toBe(960 + 18 - 230);
    expect(spot.left + CARD.width).toBeLessThanOrEqual(VIEW.width - CARD_MARGIN_PX);
  });

  it('flips above when the bottom edge has no room', () => {
    const spot = placeCard({ anchor: dot(100, 700), card: CARD, view: VIEW });

    expect(spot.side).toBe(CardSide.Above);
    expect(spot.top).toBe(700 - CARD_GAP_PX - 200);
  });

  it('flips both ways in the bottom right corner', () => {
    const spot = placeCard({ anchor: dot(980, 780), card: CARD, view: VIEW });

    expect(spot).toMatchObject({ side: CardSide.Above, left: VIEW.width - CARD_MARGIN_PX - 230 });
    expect(spot.left + CARD.width).toBeLessThanOrEqual(VIEW.width - CARD_MARGIN_PX);
  });

  it('clamps to the margin when the badge sits past the view', () => {
    const spot = placeCard({ anchor: dot(-40, 100), card: CARD, view: VIEW });

    expect(spot.left).toBe(CARD_MARGIN_PX);
  });

  it('caps a card taller than the view and scrolls inside it', () => {
    const spot = placeCard({ anchor: dot(100, 300), card: { width: 230, height: 2000 }, view: VIEW });

    expect(spot.maxHeight).toBeLessThanOrEqual(VIEW.height - 2 * CARD_MARGIN_PX);
    expect(spot.top).toBeGreaterThanOrEqual(CARD_MARGIN_PX);
    expect(spot.top + spot.maxHeight).toBeLessThanOrEqual(VIEW.height - CARD_MARGIN_PX);
  });

  it('caps a card wider than the view', () => {
    const spot = placeCard({ anchor: dot(100, 100), card: { width: 2000, height: 100 }, view: VIEW });

    expect(spot).toMatchObject({ left: CARD_MARGIN_PX, maxWidth: VIEW.width - 2 * CARD_MARGIN_PX });
  });

  it('lets the card leave a narrow frame as long as it stays in the view', () => {
    const frame = { x: 300, y: 0, width: 375, height: 800 };
    const anchor = dot(frame.x + frame.width - 30, 100);
    const spot = placeCard({ anchor, card: CARD, view: VIEW });

    expect(spot.left + CARD.width).toBeGreaterThan(frame.x + frame.width);
    expect(spot.left + CARD.width).toBeLessThanOrEqual(VIEW.width - CARD_MARGIN_PX);
  });

  it('keeps the margin when the badge is scrolled above the view', () => {
    const spot = placeCard({ anchor: dot(100, -60), card: CARD, view: VIEW });

    expect(spot.top).toBeGreaterThanOrEqual(CARD_MARGIN_PX);
    expect(spot.top + spot.maxHeight).toBeLessThanOrEqual(VIEW.height - CARD_MARGIN_PX);
  });

  it('respects a view that does not start at the origin', () => {
    const view = { x: 200, y: 50, width: 600, height: 500 };
    const spot = placeCard({ anchor: dot(300, 55), card: CARD, view });

    expect(spot.left).toBe(300);
    expect(spot.top).toBe(55 + 18 + CARD_GAP_PX);
  });
});
