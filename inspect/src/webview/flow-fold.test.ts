import { describe, expect, it } from 'vitest';
import { foldOf, placement } from './flow-fold';

describe('foldOf', () => {
  it('is the height of the viewport a desktop card shows, since it crops the picture to its own shape', () => {
    expect(foldOf({ w: 1280, h: 800 })).toBe(800);
    expect(foldOf({ w: 1000, h: 500 })).toBe(500);
    expect(foldOf({ w: 916, h: 960 })).toBe(572.5);
  });

  it('is the whole viewport on a phone, whose card keeps the proportions', () => {
    expect(foldOf({ w: 390, h: 844 })).toBe(844);
  });
});

describe('placement', () => {
  const desktop = { w: 1280, h: 800 };

  it('keeps an element that is on the first screen where it was, without scrolling', () => {
    expect(placement({ x: 100, y: 200, w: 120, h: 40 }, 0, desktop)).toEqual({ scrollTo: null, rect: { x: 100, y: 200, w: 120, h: 40 } });
  });

  it('puts an element the visitor scrolled to back at the top of the page when it fits the first screen', () => {
    expect(placement({ x: 100, y: 100, w: 120, h: 40 }, 300, desktop).rect).toEqual({ x: 100, y: 400, w: 120, h: 40 });
  });

  it('scrolls to an element below the first screen, so it lands a quarter of the way down the picture', () => {
    const found = placement({ x: 100, y: 100, w: 120, h: 40 }, 1100, desktop);

    expect(found.scrollTo).toBe(1000);
    expect(found.rect).toEqual({ x: 100, y: 200, w: 120, h: 40 });
  });

  it('never scrolls further than the visitor did, since the page may not reach further', () => {
    const found = placement({ x: 100, y: 120, w: 120, h: 40 }, 1000, desktop);

    expect(found.scrollTo).toBe(920);
    expect(placement({ x: 100, y: 50, w: 120, h: 40 }, 1000, desktop).scrollTo).toBe(850);
  });

  it('scrolls to an element below the part of a tall viewport the card shows', () => {
    expect(placement({ x: 10, y: 618, w: 100, h: 40 }, 0, { w: 916, h: 960 }).scrollTo).toBe(475);
  });
});
