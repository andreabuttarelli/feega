import { describe, expect, it } from 'vitest';
import type { Source } from '../messages';
import { pinSlotOf, type ReviewPin } from '../personas/review-pins';
import { reviewTracking } from './review-tracking.svelte';

const pin = (id: string, line = 4): ReviewPin => ({ id, persona: 'mia', source: { file: 'p.svelte', line, col: 0 }, stack: 0, maybeFixed: false });

function rig() {
  const calls: [string, Source | null][] = [];
  const tracking = reviewTracking((slot, source) => void calls.push([slot, source]));

  return { calls, tracking };
}

describe('review tracking', () => {
  it('follows each pin once', () => {
    const { calls, tracking } = rig();

    tracking.sync([pin('a')]);
    tracking.sync([pin('a')]);

    expect(calls).toEqual([[pinSlotOf('a'), { file: 'p.svelte', line: 4, col: 0 }]]);
  });

  it('follows a pin again when its source moves', () => {
    const { calls, tracking } = rig();

    tracking.sync([pin('a')]);
    tracking.sync([pin('a', 9)]);

    expect(calls).toHaveLength(2);
  });

  it('stops following a pin that went away and forgets its rect', () => {
    const { calls, tracking } = rig();
    tracking.sync([pin('a')]);
    tracking.rect(pinSlotOf('a'), { x: 1, y: 2, width: 3, height: 4 });

    tracking.sync([]);

    expect(calls.at(-1)).toEqual([pinSlotOf('a'), null]);
    expect(tracking.rects).toEqual({});
  });

  it('keeps the rect of its slots and leaves other slots alone', () => {
    const { tracking } = rig();

    expect(tracking.rect(pinSlotOf('a'), { x: 1, y: 2, width: 3, height: 4 })).toBe(true);
    expect(tracking.rects.a).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    expect(tracking.rect('selected', null)).toBe(false);
  });
});
