import { describe, expect, it } from 'vitest';
import { Grip, MIN_SIZE, dragged, draggedKeeping } from './board-drag';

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

describe('board drag keeping the proportion', () => {
  it('scales from a corner with the opposite corner still', () => {
    expect(draggedKeeping(box, Grip.SE, 100, 5)).toEqual({ x: 100, y: 100, w: 300, h: 150 });
    expect(draggedKeeping(box, Grip.NW, 20, 5)).toEqual({ x: 110, y: 105, w: 190, h: 95 });
  });

  it('scales both axes from a side grip', () => {
    expect(draggedKeeping(box, Grip.E, 100, 999)).toEqual({ x: 100, y: 100, w: 300, h: 150 });
    expect(draggedKeeping(box, Grip.N, 999, -50)).toEqual({ x: 100, y: 50, w: 300, h: 150 });
    expect(draggedKeeping(box, Grip.W, -100, 0)).toEqual({ x: 0, y: 100, w: 300, h: 150 });
  });

  it('never shrinks below the minimum', () => {
    const small = draggedKeeping(box, Grip.SE, -500, -500);

    expect(Math.min(small.w, small.h)).toBe(MIN_SIZE);
    expect(small.w / small.h).toBeCloseTo(2);
  });
});
