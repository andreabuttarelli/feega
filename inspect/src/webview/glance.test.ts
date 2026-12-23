import { describe, expect, it } from 'vitest';
import { GLANCE, HOLD_MAX_MS, HOLD_MIN_MS, Look, PAUSE_MAX_MS, PAUSE_MIN_MS, nextGlance } from './glance';

const sequence = (draws: number[]) => {
  let at = 0;

  return () => draws[at++ % draws.length];
};

describe('nextGlance', () => {
  it('never repeats the previous look', () => {
    const random = sequence([0.01, 0.99, 0.5, 0.25, 0.75, 0.1, 0.9, 0.4, 0.6]);
    let previous: Look | null = null;

    for (let step = 0; step < 500; step++) {
      const next = nextGlance(previous, random);
      expect(next.look).not.toBe(previous);
      previous = next.look;
    }
  });

  it('pauses between 6 and 14 seconds and holds between 0.8 and 1.6 seconds', () => {
    for (const draw of [0, 0.3, 0.7, 0.9999]) {
      const next = nextGlance(null, () => draw);
      expect(next.pauseMs).toBeGreaterThanOrEqual(PAUSE_MIN_MS);
      expect(next.pauseMs).toBeLessThanOrEqual(PAUSE_MAX_MS);

      if (next.look !== Look.Blink) {
        expect(next.holdMs).toBeGreaterThanOrEqual(HOLD_MIN_MS);
        expect(next.holdMs).toBeLessThanOrEqual(HOLD_MAX_MS);
      }
    }
  });

  it('moves the eyes by 2 or 3 pixels at most', () => {
    for (const look of Object.values(Look)) {
      const { x, y } = GLANCE[look as Look];
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(3);
    }
  });
});
