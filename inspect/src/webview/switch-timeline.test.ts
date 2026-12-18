import { describe, expect, it } from 'vitest';
import { IN_MS, MIN_VISIBLE_MS, OUT_MS, intensityAt, isOver, type Timeline } from './switch-timeline';

const open = (startedAt = 0): Timeline => ({ startedAt, endedAt: null });

describe('the switch timeline', () => {
  it('starts at nothing and reaches full while the switch is still running', () => {
    expect(intensityAt(open(), 0)).toBe(0);
    expect(intensityAt(open(), IN_MS * 4)).toBe(1);
  });

  it('never flashes: a switch that ends at once still holds for the minimum', () => {
    const line: Timeline = { startedAt: 0, endedAt: 10 };

    expect(isOver(line, MIN_VISIBLE_MS + OUT_MS - 1)).toBe(false);
    expect(intensityAt(line, MIN_VISIBLE_MS - 1)).toBeGreaterThan(0.5);
  });

  it('un-warps from the moment the switch completes', () => {
    const line: Timeline = { startedAt: 0, endedAt: 3000 };

    expect(intensityAt(line, 3000)).toBe(1);
    expect(intensityAt(line, 3000 + OUT_MS / 2)).toBeLessThan(1);
    expect(intensityAt(line, 3000 + OUT_MS)).toBe(0);
    expect(isOver(line, 3000 + OUT_MS)).toBe(true);
  });

  it('is not over while the switch runs', () => {
    expect(isOver(open(), 60_000)).toBe(false);
  });

  it('eases like an expo: slow start, fast middle', () => {
    const early = intensityAt(open(), IN_MS * 0.1);
    const middle = intensityAt(open(), IN_MS * 0.5);

    expect(early).toBeLessThan(0.02);
    expect(middle).toBeGreaterThan(0.4);
  });
});
