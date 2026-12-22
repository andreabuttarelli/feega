import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { settledBox, visibleBox } from './board-picture';

const item = (over: Partial<Item>): Item => ({ id: 'a', kind: ItemKind.Image, x: 10, y: 20, w: 360, h: 240, author: null, source: 'a.png', content: '', ...over });

describe('visible box of a picture', () => {
  it('is the picture fitted to the top left of a wider box', () => {
    const box = visibleBox(item({ w: 480, h: 469 }), { w: 2000, h: 2046 });

    expect(box.h).toBe(469);
    expect(box.w).toBeCloseTo((2000 * 469) / 2046, 6);
    expect([box.x, box.y]).toEqual([10, 20]);
  });

  it('keeps the box when the proportion already matches', () => {
    expect(visibleBox(item({ w: 400, h: 200 }), { w: 800, h: 400 })).toEqual({ x: 10, y: 20, w: 400, h: 200 });
  });

  it('fits a tall picture in a wide box by height', () => {
    expect(visibleBox(item({ w: 360, h: 240 }), { w: 100, h: 200 })).toEqual({ x: 10, y: 20, w: 120, h: 240 });
  });

  it('is the box itself for any other kind or an unknown picture', () => {
    expect(visibleBox(item({ kind: ItemKind.Text }), { w: 1, h: 2 })).toEqual({ x: 10, y: 20, w: 360, h: 240 });
    expect(visibleBox(item({}), null)).toEqual({ x: 10, y: 20, w: 360, h: 240 });
  });
});

describe('settled box of a new picture', () => {
  it('keeps the top left and takes the first size of the natural proportion', () => {
    expect(settledBox(item({}), { w: 2000, h: 2046 })).toEqual({ id: 'a', x: 10, y: 20, w: 469, h: 480 });
  });
});
