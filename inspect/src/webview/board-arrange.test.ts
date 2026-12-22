import { describe, expect, it } from 'vitest';
import { Align, Axis, Layer, align, distribute, layered, nudged } from './board-arrange';

const box = (id: string, x: number, y: number, w = 100, h = 50) => ({ id, x, y, w, h });

describe('align', () => {
  const group = [box('a', 0, 0, 100, 50), box('b', 200, 100, 40, 20), box('c', 50, 300, 60, 80)];

  it('left puts every item on the leftmost edge', () => {
    expect(align(group, Align.Left).map((one) => one.x)).toEqual([0, 0, 0]);
  });

  it('right puts every right edge on the rightmost one', () => {
    expect(align(group, Align.Right).map((one) => one.x + one.w)).toEqual([240, 240, 240]);
  });

  it('centre lines the horizontal middles up on the middle of the group', () => {
    expect(align(group, Align.Centre).map((one) => one.x + one.w / 2)).toEqual([120, 120, 120]);
  });

  it('top, middle and bottom work on the vertical axis', () => {
    expect(align(group, Align.Top).map((one) => one.y)).toEqual([0, 0, 0]);
    expect(align(group, Align.Bottom).map((one) => one.y + one.h)).toEqual([380, 380, 380]);
    expect(align(group, Align.Middle).map((one) => one.y + one.h / 2)).toEqual([190, 190, 190]);
  });

  it('keeps sizes and leaves a lone item where it is', () => {
    expect(align(group, Align.Left).map((one) => one.w)).toEqual([100, 40, 60]);
    expect(align([group[1]], Align.Left)).toEqual([group[1]]);
  });
});

describe('distribute', () => {
  it('spaces the gaps equally and keeps the outer two in place', () => {
    const out = distribute([box('a', 0, 0, 100), box('b', 110, 0, 100), box('c', 500, 0, 100)], Axis.Horizontal);

    expect(out.map((one) => one.x)).toEqual([0, 250, 500]);
  });

  it('sorts by position, not by the order of the list', () => {
    const out = distribute([box('c', 500, 0, 100), box('a', 0, 0, 100), box('b', 110, 0, 100)], Axis.Horizontal);

    expect(out.find((one) => one.id === 'b')!.x).toBe(250);
  });

  it('works vertically', () => {
    const out = distribute([box('a', 0, 0, 10, 50), box('b', 0, 60, 10, 50), box('c', 0, 400, 10, 50)], Axis.Vertical);

    expect(out.map((one) => one.y)).toEqual([0, 200, 400]);
  });

  it('does nothing below three items', () => {
    const two = [box('a', 0, 0), box('b', 300, 0)];

    expect(distribute(two, Axis.Horizontal)).toEqual(two);
  });
});

describe('layered', () => {
  const all = ['a', 'b', 'c', 'd'];

  it('front moves the selection last, keeping its stacking order', () => {
    expect(layered(all, ['b', 'a'], Layer.Front)).toEqual(['c', 'd', 'a', 'b']);
  });

  it('back moves the selection first', () => {
    expect(layered(all, ['d', 'c'], Layer.Back)).toEqual(['c', 'd', 'a', 'b']);
  });
});

describe('nudged', () => {
  it('moves by one world pixel, ten with shift', () => {
    expect(nudged(box('a', 5, 5), 'ArrowRight', false)).toMatchObject({ x: 6, y: 5 });
    expect(nudged(box('a', 5, 5), 'ArrowUp', true)).toMatchObject({ x: 5, y: -5 });
  });
});
