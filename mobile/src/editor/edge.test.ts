import { describe, expect, it } from 'vitest';
import { EDGE_PX, SWIPE_PX, isEdgeBack } from './edge';

describe('the edge swipe back', () => {
  it('goes back for a swipe to the right that starts at the left edge', () => {
    expect(isEdgeBack({ startX: 4, dx: SWIPE_PX + 1, dy: 5 })).toBe(true);
  });

  it('ignores a swipe that starts away from the edge', () => {
    expect(isEdgeBack({ startX: EDGE_PX + 1, dx: 200, dy: 0 })).toBe(false);
  });

  it('ignores a short or mostly vertical swipe', () => {
    expect(isEdgeBack({ startX: 4, dx: SWIPE_PX - 1, dy: 0 })).toBe(false);
    expect(isEdgeBack({ startX: 4, dx: 80, dy: 120 })).toBe(false);
  });
});
