import { describe, expect, it } from 'vitest';
import { DEFAULT_WINDOW, Edge, MIN_CANVAS_PX, MIN_WINDOW, SNAP_ZONE_PX, Side, cascade, clampDock, shiftOf, clampRect, dockedRect, moveBy, raise, resizeRect, snapAt } from './window-geometry';

const AREA = { x: 48, y: 0, w: 1392, h: 900 };

describe('window geometry', () => {
  it('keeps a rect inside the area', () => {
    expect(clampRect({ x: 0, y: -40, w: 400, h: 560 }, AREA)).toEqual({ x: 48, y: 0, w: 400, h: 560 });
    expect(clampRect({ x: 1300, y: 700, w: 400, h: 560 }, AREA)).toEqual({ x: 1040, y: 340, w: 400, h: 560 });
  });

  it('raises a rect that is too small to the minimum size', () => {
    expect(clampRect({ x: 100, y: 100, w: 50, h: 50 }, AREA)).toEqual({ x: 100, y: 100, ...MIN_WINDOW });
  });

  it('shrinks a rect that is larger than the area', () => {
    const small = { x: 0, y: 0, w: 300, h: 300 };

    expect(clampRect({ x: 0, y: 0, w: 400, h: 560 }, small)).toEqual({ x: 0, y: 0, w: 300, h: 300 });
  });

  it('moves by a delta and stays inside', () => {
    expect(moveBy({ x: 100, y: 100, w: 400, h: 560 }, 50, -500, AREA)).toEqual({ x: 150, y: 0, w: 400, h: 560 });
  });

  it('snaps only within a few pixels of the edge, the same on both sides', () => {
    const FEW_PX = 8;
    const reach = Array.from({ length: 40 }, (_, depth) => depth);

    expect(SNAP_ZONE_PX).toBeLessThanOrEqual(FEW_PX);
    reach.forEach((depth) => {
      expect(snapAt(AREA.x + AREA.w - 1 - depth, AREA) === Side.Right).toBe(snapAt(AREA.x + depth, AREA) === Side.Left);
    });
  });

  it('snaps when the pointer reaches the left or right edge', () => {
    expect(snapAt(AREA.x + SNAP_ZONE_PX - 1, AREA)).toBe(Side.Left);
    expect(snapAt(AREA.x + AREA.w - SNAP_ZONE_PX + 1, AREA)).toBe(Side.Right);
    expect(snapAt(AREA.x + AREA.w / 2, AREA)).toBe(Side.None);
  });

  it('docks full height on the chosen side', () => {
    expect(dockedRect(Side.Left, AREA, 420)).toEqual({ x: 48, y: 0, w: 420, h: 900 });
    expect(dockedRect(Side.Right, AREA, 420)).toEqual({ x: 1020, y: 0, w: 420, h: 900 });
  });

  it('never lets a dock take the whole canvas', () => {
    expect(clampDock(2000, 0, AREA)).toBe(AREA.w - MIN_CANVAS_PX);
    expect(clampDock(2000, 400, AREA)).toBe(AREA.w - MIN_CANVAS_PX - 400);
    expect(clampDock(100, 0, AREA)).toBe(MIN_WINDOW.w);
  });

  it('resizes from the east edge', () => {
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.E, 60, 99, AREA)).toEqual({ x: 100, y: 100, w: 460, h: 560 });
  });

  it('moves the origin when resizing from the west or north edge', () => {
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.W, -40, 0, AREA)).toEqual({ x: 60, y: 100, w: 440, h: 560 });
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.N, 0, -30, AREA)).toEqual({ x: 100, y: 70, w: 400, h: 590 });
  });

  it('resizes from a corner on both axes', () => {
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.SE, 20, 30, AREA)).toEqual({ x: 100, y: 100, w: 420, h: 590 });
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.NW, -20, -30, AREA)).toEqual({ x: 80, y: 70, w: 420, h: 590 });
  });

  it('stops at the minimum size and keeps the opposite edge still', () => {
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.W, 900, 0, AREA)).toEqual({ x: 100 + 400 - MIN_WINDOW.w, y: 100, w: MIN_WINDOW.w, h: 560 });
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.N, 0, 900, AREA)).toEqual({ x: 100, y: 100 + 560 - MIN_WINDOW.h, w: 400, h: MIN_WINDOW.h });
  });

  it('stops at the area edge', () => {
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.E, 5000, 0, AREA)).toEqual({ x: 100, y: 100, w: AREA.x + AREA.w - 100, h: 560 });
    expect(resizeRect({ x: 100, y: 100, w: 400, h: 560 }, Edge.W, -5000, 0, AREA)).toEqual({ x: AREA.x, y: 100, w: 500 - AREA.x, h: 560 });
  });

  it('brings a window to the front without losing the others', () => {
    expect(raise(['a', 'b', 'c'], 'a')).toEqual(['b', 'c', 'a']);
    expect(raise(['a', 'b', 'c'], 'c')).toEqual(['a', 'b', 'c']);
    expect(raise(['a', 'b'], 'z')).toEqual(['a', 'b', 'z']);
  });

  it('cascades new windows from the top right, each offset from the last', () => {
    const first = cascade(0, AREA);
    const second = cascade(1, AREA);

    expect(first).toMatchObject(DEFAULT_WINDOW);
    expect(second.x).toBeLessThan(first.x);
    expect(second.y).toBeGreaterThan(first.y);
    expect(clampRect(second, AREA)).toEqual(second);
  });

  it('wraps the cascade so a window never leaves the area', () => {
    for (let index = 0; index < 20; index++) {
      const rect = cascade(index, AREA);

      expect(clampRect(rect, AREA)).toEqual(rect);
    }
  });
});

describe('a window being dragged', () => {
  it('moves by transform and keeps left and top where they were committed', () => {
    const rect = { x: 100, y: 50, w: 300, h: 200 };

    expect(shiftOf(rect, { x: 130, y: 20, w: 300, h: 200 })).toBe('translate(30px, -30px)');
  });
});

