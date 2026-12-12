import { describe, expect, it } from 'vitest';
import { bubbleSize, placeBubble } from './swarm-bubble';

const card = { x: 0, y: 0, width: 1000, height: 800 };
const size = { width: 400, height: 200 };
const overlaps = (a: typeof card, b: typeof card) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('placeBubble', () => {
  it('never covers the card it belongs to', () => {
    const at = placeBubble({ anchor: { x: 500, y: 400 }, size, card, taken: [] });

    expect(overlaps({ ...at, ...size }, card)).toBe(false);
  });

  it('puts the bubble beside the card, level with the element', () => {
    const at = placeBubble({ anchor: { x: 900, y: 300 }, size, card, taken: [] });

    expect(at.x).toBeGreaterThanOrEqual(card.width);
    expect(at.y).toBeGreaterThan(150);
    expect(at.y).toBeLessThan(300);
  });

  it('goes to another side when a neighbour card is in the way', () => {
    const neighbour = { x: 1040, y: 0, width: 1000, height: 800 };

    const at = placeBubble({ anchor: { x: 900, y: 300 }, size, card, taken: [neighbour] });

    expect(overlaps(at, neighbour)).toBe(false);
    expect(overlaps(at, card)).toBe(false);
  });

  it('keeps clear of bubbles already placed', () => {
    const first = placeBubble({ anchor: { x: 900, y: 300 }, size, card, taken: [] });

    const second = placeBubble({ anchor: { x: 900, y: 320 }, size, card, taken: [first] });

    expect(overlaps(second, first)).toBe(false);
  });

  it('keeps the bubble the same size on screen whatever the zoom', () => {
    expect(bubbleSize(0.4).width * 0.4).toBeCloseTo(bubbleSize(1).width, 5);
  });
});
