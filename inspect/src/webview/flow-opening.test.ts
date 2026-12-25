import { describe, expect, it } from 'vitest';
import { HEADING_PAD, HEADING_TOP, openingView } from './flow-opening';

const box = (x: number, y: number) => ({ x, y, w: 300, h: 400 });
const SCREEN = { id: 'screen:/', box: box(500, 300), picture: box(500, 300) };
const VIEWPORT = { w: 1400, h: 900 };

describe('the flow map opening view', () => {
  it('leaves the heading under the top edge when a screen sits far down', () => {
    const view = openingView([SCREEN], VIEWPORT)!;

    expect(view.y + HEADING_TOP * view.scale).toBeGreaterThanOrEqual(HEADING_PAD);
  });

  it('keeps the first screen in view', () => {
    const view = openingView([SCREEN], VIEWPORT)!;

    expect(view.y + SCREEN.box.y * view.scale).toBeLessThan(VIEWPORT.h);
  });
});
