import { describe, expect, it } from 'vitest';
import { DAY_WINDOW_MS, HOUR_MS } from './limits';
import { leavesWindowAt, ranInMs } from './time-ran';

const NOW = Date.parse('2026-12-24T09:00:00Z');
const at = (iso: string) => Date.parse(iso);
const DAY_START = NOW - DAY_WINDOW_MS;

describe('the time a machine really ran', () => {
  it('counts the duration of a reused machine, not the time from its first start to its last stop', () => {
    const second = { startedAtMs: at('2026-12-23T22:50:11Z'), stoppedAtMs: at('2026-12-24T08:46:11Z'), durationMs: 2_400_000 };

    expect(ranInMs(second, DAY_START, NOW)).toBe(2_400_000);
  });

  it('never counts more than the part of the span inside the window', () => {
    const ran = { startedAtMs: NOW - 26 * HOUR_MS, stoppedAtMs: NOW - 23 * HOUR_MS, durationMs: 3 * HOUR_MS };

    expect(ranInMs(ran, DAY_START, NOW)).toBe(HOUR_MS);
  });

  it('counts a span without a duration from its start to its stop', () => {
    expect(ranInMs({ startedAtMs: NOW - 5 * HOUR_MS, stoppedAtMs: NOW - 2 * HOUR_MS }, DAY_START, NOW)).toBe(3 * HOUR_MS);
  });

  it('counts a running span up to now, whatever duration it carries', () => {
    expect(ranInMs({ startedAtMs: NOW - 2 * HOUR_MS, stoppedAtMs: null, durationMs: HOUR_MS }, DAY_START, NOW)).toBe(2 * HOUR_MS);
  });

  it('leaves the window at its start when it ran without a break, and at its stop when it has gaps', () => {
    const solid = { startedAtMs: NOW - 10 * HOUR_MS, stoppedAtMs: NOW - 5 * HOUR_MS, durationMs: 5 * HOUR_MS };
    const gaps = { startedAtMs: NOW - 10 * HOUR_MS, stoppedAtMs: NOW - 5 * HOUR_MS, durationMs: HOUR_MS };

    expect(leavesWindowAt(solid, DAY_WINDOW_MS)).toBe(solid.startedAtMs + DAY_WINDOW_MS);
    expect(leavesWindowAt(gaps, DAY_WINDOW_MS)).toBe(gaps.stoppedAtMs + DAY_WINDOW_MS);
  });
});
