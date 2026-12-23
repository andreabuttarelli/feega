import { ProviderKind } from './provider';
import { describe, expect, it } from 'vitest';
import { CapHit, headroomOf, spentIn } from './caps';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CAPS = { dailyMicros: 1_000_000, monthlyMicros: 5_000_000 };

const done = (agoMs: number, micros: number) => ({ provider: ProviderKind.Vercel, startedAtMs: NOW - agoMs, stoppedAtMs: NOW - agoMs + HOUR, costMicros: micros });

describe('spend in a rolling window', () => {
  it('sums the sessions that started inside it, UTC, rolling, not calendar', () => {
    const sessions = [done(1 * HOUR, 100), done(23 * HOUR, 200), done(25 * HOUR, 400)];

    expect(spentIn(sessions, DAY, NOW)).toBe(300);
  });

  it('counts a running session at worst case up to now', () => {
    const sessions = [{ provider: ProviderKind.Vercel, startedAtMs: NOW - HOUR, stoppedAtMs: null, costMicros: 0 }];

    expect(spentIn(sessions, DAY, NOW)).toBe(340_800);
  });
});

describe('the headroom of an org', () => {
  it('is open under both caps', () => {
    expect(headroomOf({ caps: CAPS, sessions: [done(2 * HOUR, 100)], snapshotBytes: 0, nowMs: NOW })).toEqual({ open: true, hit: null });
  });

  it('closes on the daily cap first', () => {
    expect(headroomOf({ caps: CAPS, sessions: [done(2 * HOUR, 1_000_000)], snapshotBytes: 0, nowMs: NOW })).toEqual({ open: false, hit: CapHit.Daily });
  });

  it('closes on the monthly cap when the day is fine', () => {
    const sessions = [done(3 * DAY, 3_000_000), done(10 * DAY, 2_000_000)];

    expect(headroomOf({ caps: CAPS, sessions, snapshotBytes: 0, nowMs: NOW })).toEqual({ open: false, hit: CapHit.Monthly });
  });

  it('counts a running session at worst case, so a cap cannot be outrun by one that never stops', () => {
    const sessions = [{ provider: ProviderKind.Vercel, startedAtMs: NOW - 7 * HOUR, stoppedAtMs: null, costMicros: 0 }];

    expect(headroomOf({ caps: CAPS, sessions, snapshotBytes: 0, nowMs: NOW }).hit).toBe(CapHit.Daily);
  });

  it('counts snapshot storage in the spend', () => {
    const tight = { dailyMicros: 10, monthlyMicros: 5_000_000 };

    expect(headroomOf({ caps: tight, sessions: [], snapshotBytes: 10_000_000_000, nowMs: NOW }).hit).toBe(CapHit.Daily);
  });
});
