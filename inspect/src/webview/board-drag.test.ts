import { describe, expect, it } from 'vitest';
import { Grip, MIN_SIZE, dragged } from './board-drag';

const box = { x: 100, y: 100, w: 200, h: 100 };

describe('board drag', () => {
  it('moves the whole box', () => {
    expect(dragged(box, Grip.Move, 30, -20)).toEqual({ x: 130, y: 80, w: 200, h: 100 });
  });

  it('grows from the bottom-right corner', () => {
    expect(dragged(box, Grip.SE, 40, 10)).toEqual({ x: 100, y: 100, w: 240, h: 110 });
  });

  it('keeps the opposite edge still from the top-left corner', () => {
    expect(dragged(box, Grip.NW, 20, 30)).toEqual({ x: 120, y: 130, w: 180, h: 70 });
  });

  it('changes one axis from a side grip', () => {
    expect(dragged(box, Grip.N, 50, -10)).toEqual({ x: 100, y: 90, w: 200, h: 110 });
    expect(dragged(box, Grip.E, 50, 999)).toEqual({ x: 100, y: 100, w: 250, h: 100 });
  });

  it('never shrinks below the minimum, and the far edge stays put', () => {
    expect(dragged(box, Grip.W, 500, 0)).toEqual({ x: 300 - MIN_SIZE, y: 100, w: MIN_SIZE, h: 100 });
    expect(dragged(box, Grip.S, 0, -500)).toEqual({ x: 100, y: 100, w: 200, h: MIN_SIZE });
  });
});
