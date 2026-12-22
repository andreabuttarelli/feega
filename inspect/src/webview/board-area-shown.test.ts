import { describe, expect, it } from 'vitest';
import { isShown, shownAfter } from './board-area-shown';

const area = shownAfter(null, { id: 'start-here', area: '1800x2400' });

describe('the camera while an agent lays out a board', () => {
  it('stays wide for what lands inside the area, and follows what lands outside', () => {
    expect(isShown(area, 'start-here', { x: 0, y: 0, w: 1080, h: 1350 })).toBe(true);
    expect(isShown(area, 'start-here', { x: 1700, y: 0, w: 400, h: 400 })).toBe(false);
    expect(isShown(area, 'other', { x: 0, y: 0, w: 10, h: 10 })).toBe(false);
  });

  it('keeps the area while items are pointed at, and drops it when the agent is done', () => {
    expect(shownAfter(area, { id: 'start-here', item: 'a' })).toBe(area);
    expect(shownAfter(area, { id: 'start-here' })).toBeNull();
    expect(shownAfter(area, { id: 'other', item: 'a' })).toBeNull();
  });
});
