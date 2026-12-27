import { describe, expect, it } from 'vitest';
import { FLOAT_MARGIN_PX, SHRUNK_PX, defaultFloat, floatFrom, floatRaw, pillPlace, raisedRect, shownRect } from './chat-float';

const area = { x: 0, y: 0, w: 1400, h: 860 };

describe('defaultFloat', () => {
  it('sits at the bottom left, 360 by 480, inside the margin', () => {
    expect(defaultFloat(area)).toEqual({ x: FLOAT_MARGIN_PX, y: 860 - 480 - FLOAT_MARGIN_PX, w: 360, h: 480, shrunk: false });
  });

  it('shrinks to fit a short window', () => {
    const small = defaultFloat({ x: 0, y: 0, w: 1400, h: 400 });

    expect(small.h).toBeLessThanOrEqual(400 - 2 * FLOAT_MARGIN_PX);
    expect(small.y).toBeGreaterThanOrEqual(0);
  });
});

describe('floatFrom', () => {
  it('brings back what was saved', () => {
    const saved = { x: 100, y: 80, w: 400, h: 500, shrunk: true };

    expect(floatFrom(floatRaw(saved), area)).toEqual(saved);
  });

  it('never leaves the window, even after the window got smaller', () => {
    const back = floatFrom(floatRaw({ x: 1300, y: 800, w: 400, h: 500, shrunk: false }), { x: 0, y: 0, w: 900, h: 600 });

    expect(back.x + back.w).toBeLessThanOrEqual(900);
    expect(back.y + back.h).toBeLessThanOrEqual(600);
  });

  it('falls back to the first place when nothing usable was saved', () => {
    expect(floatFrom(null, area)).toEqual(defaultFloat(area));
    expect(floatFrom('{oops', area)).toEqual(defaultFloat(area));
    expect(floatFrom(JSON.stringify({ x: 'a' }), area)).toEqual(defaultFloat(area));
  });
});

describe('shownRect', () => {
  it('shrunk keeps the bottom edge and the width, and is only the input pill high', () => {
    expect(shownRect({ x: 10, y: 300, w: 360, h: 480, shrunk: true })).toEqual({ x: 10, y: 300 + 480 - SHRUNK_PX, w: 360, h: SHRUNK_PX });
  });

  it('open is the rect itself', () => {
    expect(shownRect({ x: 10, y: 300, w: 360, h: 480, shrunk: false })).toEqual({ x: 10, y: 300, w: 360, h: 480 });
  });
});

describe('raisedRect', () => {
  it('grows upwards to 680 px and keeps the bottom edge', () => {
    expect(raisedRect({ x: 10, y: 400, w: 360, h: 300, shrunk: false }, area)).toEqual({ x: 10, y: 20, w: 360, h: 680 });
  });

  it('is the free height minus 24 when the window is shorter', () => {
    const short = { x: 0, y: 0, w: 1400, h: 600 };

    expect(raisedRect({ x: 10, y: 300, w: 360, h: 280, shrunk: false }, short)).toEqual({ x: 10, y: 4, w: 360, h: 576 });
  });

  it('lifts a shrunk window above its pill', () => {
    expect(raisedRect({ x: 10, y: 380, w: 360, h: 480, shrunk: true }, area)).toEqual({ x: 10, y: 180, w: 360, h: 680 });
  });

  it('stays inside the window', () => {
    const lifted = raisedRect({ x: 10, y: 20, w: 360, h: 200, shrunk: false }, area);

    expect(lifted.y).toBeGreaterThanOrEqual(0);
  });
});

it('moves the toolbar beside the floating chat only when it would cover its field', () => {
  const box = { x: 0, y: 0, w: 848, h: 850 };
  const chat = { x: 16, y: 354, w: 360, h: 480 };

  expect(pillPlace(box, chat, 306)).toEqual({ x: 616, w: 448 });
  expect(pillPlace({ ...box, w: 1400 }, chat, 306).x).toBe(700);
  expect(pillPlace(box, { ...chat, y: 100 }, 306).x).toBe(424);
  expect(pillPlace(box, null, 306).x).toBe(424);
});
