import { describe, expect, it } from 'vitest';
import { FLOAT_GAP_PX, FLOAT_MARGIN_PX, NAME_ROOM_PX, Side, floatAt } from './board-float';

const canvas = { w: 1000, h: 700 };
const bar = { w: 200, h: 40 };

describe('floatAt', () => {
  it('centres the bar above the box, a gap away', () => {
    const at = floatAt({ box: { x: 400, y: 300, w: 200, h: 100 }, canvas, bar, named: false });

    expect(at).toEqual({ x: 400, y: 300 - FLOAT_GAP_PX - bar.h, side: Side.Above });
  });

  it('clears the item name when the selection has one', () => {
    const at = floatAt({ box: { x: 400, y: 300, w: 200, h: 100 }, canvas, bar, named: true });

    expect(at.y).toBe(300 - FLOAT_GAP_PX - NAME_ROOM_PX - bar.h);
  });

  it('goes below when there is no room above', () => {
    const at = floatAt({ box: { x: 400, y: 20, w: 200, h: 100 }, canvas, bar, named: false });

    expect(at).toEqual({ x: 400, y: 120 + FLOAT_GAP_PX, side: Side.Below });
  });

  it('stays inside the canvas sideways', () => {
    expect(floatAt({ box: { x: 0, y: 300, w: 20, h: 20 }, canvas, bar, named: false }).x).toBe(FLOAT_MARGIN_PX);
    expect(floatAt({ box: { x: 990, y: 300, w: 20, h: 20 }, canvas, bar, named: false }).x).toBe(canvas.w - bar.w - FLOAT_MARGIN_PX);
  });

  it('stays inside the canvas when the selection fills it', () => {
    const at = floatAt({ box: { x: -500, y: -500, w: 3000, h: 3000 }, canvas, bar, named: false });

    expect(at.y).toBeGreaterThanOrEqual(FLOAT_MARGIN_PX);
    expect(at.y + bar.h).toBeLessThanOrEqual(canvas.h);
  });
});
