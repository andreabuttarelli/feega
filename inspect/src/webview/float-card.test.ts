import { describe, expect, it } from 'vitest';
import { CARD_GAP_PX, CARD_MARGIN_PX, CardSide, anchorOf, isVisible, placeCard, placeInParent } from './float-card';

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

describe('anchorOf', () => {
  const BADGE = 18;
  const element = { width: 100, height: 40 };

  it('spans the element and its badge, which sits on the bottom left corner', () => {
    const anchor = anchorOf({ x: 91, y: 131, width: BADGE, height: BADGE }, element, 1);

    expect(anchor).toEqual({ x: 91, y: 100, width: 109, height: 49 });
  });

  it('follows the preview scale', () => {
    const anchor = anchorOf({ x: 91, y: 131, width: BADGE, height: BADGE }, element, 0.5);

    expect(anchor).toEqual({ x: 91, y: 120, width: 59, height: 29 });
  });

  it('keeps a card flipped above off the element it belongs to', () => {
    const anchor = anchorOf({ x: 91, y: 731, width: BADGE, height: BADGE }, element, 1);
    const spot = placeCard({ anchor, card: { width: 230, height: 100 }, view: VIEW });

    expect(spot.side).toBe(CardSide.Above);
    expect(spot.top + spot.maxHeight).toBeLessThanOrEqual(anchor.y - CARD_GAP_PX);
  });
});

describe('isVisible', () => {
  it('is true while any part of the anchor is inside the view', () => {
    expect(isVisible(dot(100, 100), VIEW)).toBe(true);
    expect(isVisible(dot(-10, 100), VIEW)).toBe(true);
    expect(isVisible(dot(990, 790), VIEW)).toBe(true);
  });

  it('is false once the anchor has left the view', () => {
    expect(isVisible(dot(100, -40), VIEW)).toBe(false);
    expect(isVisible(dot(100, 900), VIEW)).toBe(false);
    expect(isVisible(dot(1100, 100), VIEW)).toBe(false);
  });
});

describe('placeInParent', () => {
  const parentAt = (x: number, width: number) => ({ x, y: 0, width, height: 800 });
  const BOX = { width: 320, height: 300 };

  it('stays inside the window when the chat is far from the left edge', () => {
    const parent = parentAt(260, 740);
    const spot = placeInParent({ parent, card: BOX, view: VIEW, top: 48 });

    expect(parent.x + spot.left + BOX.width).toBeLessThanOrEqual(VIEW.width - CARD_MARGIN_PX);
    expect(parent.x + spot.left).toBeGreaterThanOrEqual(CARD_MARGIN_PX);
  });

  it('stays inside the window when the chat overflows the right edge', () => {
    const parent = parentAt(900, 420);
    const spot = placeInParent({ parent, card: BOX, view: VIEW, top: 48 });

    expect(parent.x + spot.left + BOX.width).toBeLessThanOrEqual(VIEW.width - CARD_MARGIN_PX);
  });

  it('shrinks in a window narrower than the card', () => {
    const spot = placeInParent({ parent: parentAt(0, 300), card: BOX, view: { ...VIEW, width: 280 }, top: 48 });

    expect(spot.maxWidth).toBe(280 - 2 * CARD_MARGIN_PX);
  });

  it('scrolls inside a window shorter than the card', () => {
    const spot = placeInParent({ parent: parentAt(0, 500), card: BOX, view: { ...VIEW, height: 200 }, top: 48 });

    expect(spot.top + spot.maxHeight).toBeLessThanOrEqual(200 - CARD_MARGIN_PX);
  });
});
