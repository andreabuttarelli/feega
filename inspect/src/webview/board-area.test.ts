import { describe, expect, it } from 'vitest';
import { Grip } from './board-drag';
import { BLOCK_WIDTH_PX, PAGE_AREA, PROBE_LARGE, PROBE_SMALL, fillOf, firstArea, resizedBox, sidesOf } from './board-area';

const natural = (width: number, height: number) => ({ width, height });

describe('which sides of a component follow their container', () => {
  it('says a button does not follow, whatever the container', () => {
    expect(fillOf(natural(96, 36), natural(96, 36))).toEqual({ w: false, h: false });
  });

  it('says a component made of 100% follows the container in both directions', () => {
    expect(fillOf(natural(PROBE_SMALL.width, PROBE_SMALL.height), natural(PROBE_LARGE.width, PROBE_LARGE.height))).toEqual({ w: true, h: true });
  });

  it('says a block that fills the width only follows in width', () => {
    expect(fillOf(natural(PROBE_SMALL.width, 200), natural(PROBE_LARGE.width, 200))).toEqual({ w: true, h: false });
  });

  it('does not take a small growth for following', () => {
    expect(fillOf(natural(300, 100), natural(340, 100))).toEqual({ w: false, h: false });
  });
});

describe('the area a component gets when it lands', () => {
  it('keeps hugging a component with a natural size', () => {
    expect(firstArea(natural(96, 36), { w: false, h: false })).toEqual({});
  });

  it('gives a page size to one that fills both directions', () => {
    expect(firstArea(natural(40, 0), { w: true, h: true })).toEqual({ w: PAGE_AREA.w, h: PAGE_AREA.h });
  });

  it('gives a block width to one that fills the width only', () => {
    expect(firstArea(natural(40, 120), { w: true, h: false })).toEqual({ w: BLOCK_WIDTH_PX });
  });

  it('gives a size to a direction that came out empty even when it does not follow', () => {
    expect(firstArea(natural(200, 0), { w: false, h: false })).toEqual({ h: PAGE_AREA.h });
  });

  it('gives both to a component that came out empty in both directions', () => {
    expect(firstArea(natural(0, 0), { w: false, h: false })).toEqual({ w: PAGE_AREA.w, h: PAGE_AREA.h });
  });
});

describe('which sides a handle fixes', () => {
  it.each([
    [Grip.E, { w: true, h: false }],
    [Grip.W, { w: true, h: false }],
    [Grip.N, { w: false, h: true }],
    [Grip.S, { w: false, h: true }],
    [Grip.SE, { w: true, h: true }],
    [Grip.NW, { w: true, h: true }]
  ])('%s', (grip, sides) => {
    expect(sidesOf(grip as Exclude<Grip, Grip.Move>)).toEqual(sides);
  });
});

describe('resizing the area', () => {
  const box = { x: 100, y: 100, w: 400, h: 200 };

  it('moves the dragged edges only', () => {
    expect(resizedBox(box, Grip.SE, 50, 20, false)).toEqual({ x: 100, y: 100, w: 450, h: 220 });
    expect(resizedBox(box, Grip.W, -30, 0, false)).toEqual({ x: 70, y: 100, w: 430, h: 200 });
  });

  it('never goes under 24 pixels', () => {
    expect(resizedBox(box, Grip.E, -1000, 0, false).w).toBe(24);
    expect(resizedBox(box, Grip.N, 0, 1000, false)).toEqual({ x: 100, y: 276, w: 400, h: 24 });
  });

  it('keeps the proportion with shift, anchored at the opposite corner', () => {
    expect(resizedBox(box, Grip.SE, 200, 10, true)).toEqual({ x: 100, y: 100, w: 600, h: 300 });
    expect(resizedBox(box, Grip.NW, -100, -10, true)).toEqual({ x: 0, y: 50, w: 500, h: 250 });
  });

  it('keeps the proportion from a side by changing the other direction', () => {
    expect(resizedBox(box, Grip.E, 200, 0, true)).toEqual({ x: 100, y: 100, w: 600, h: 300 });
    expect(resizedBox(box, Grip.S, 0, 100, true)).toEqual({ x: 100, y: 100, w: 600, h: 300 });
  });

  it('keeps the proportion at the minimum too', () => {
    const small = resizedBox(box, Grip.SE, -1000, -1000, true);

    expect(small.h).toBe(24);
    expect(small.w).toBe(48);
  });
});
