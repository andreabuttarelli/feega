import { describe, expect, it } from 'vitest';
import { RAIL_DEFAULT_PX, RAIL_MAX_PX, RAIL_MIN_PX, clampRail, railWidthFrom } from './rail-width';

describe('the sidebar width', () => {
  it('starts at 288 and stays between 240 and 480', () => {
    expect([RAIL_MIN_PX, RAIL_DEFAULT_PX, RAIL_MAX_PX]).toEqual([240, 288, 480]);
    expect(clampRail(100)).toBe(RAIL_MIN_PX);
    expect(clampRail(999)).toBe(RAIL_MAX_PX);
    expect(clampRail(333.4)).toBe(333);
  });

  it('never takes more than half the window', () => {
    expect(clampRail(480, 600)).toBe(300);
    expect(clampRail(480, 500)).toBe(250);
    expect(clampRail(200, 400)).toBe(240);
    expect(clampRail(480, 1440)).toBe(480);
  });

  it('reads a saved width safely', () => {
    expect(railWidthFrom(360)).toBe(360);
    expect(railWidthFrom('360')).toBe(360);
    expect(railWidthFrom(999)).toBe(RAIL_MAX_PX);
    expect(railWidthFrom(10)).toBe(RAIL_MIN_PX);
    expect(railWidthFrom(null)).toBe(RAIL_DEFAULT_PX);
    expect(railWidthFrom('wide')).toBe(RAIL_DEFAULT_PX);
    expect(railWidthFrom(-5)).toBe(RAIL_DEFAULT_PX);
  });
});
