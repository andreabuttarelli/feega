import { describe, expect, it } from 'vitest';
import { WORST_CASE_CPU_SHARE, bookSession, hourMicros, runningCost, snapshotMicrosPerDay } from './cost';
import { ProviderKind } from './provider';

const HOUR = 3_600_000;

describe('what a provider session cost', () => {
  it('is memory by wall time plus CPU by the active CPU the provider measured', () => {
    const booked = bookSession({ durationMs: HOUR, activeCpuMs: HOUR / 5, deadlineWallMs: null });

    expect(booked).toEqual({ micros: 84_800 + 25_600, worstCase: false });
  });

  it('matches the plan: 2 vCPU and 4 GB with one vCPU busy for an hour is 213 thousandths of a dollar', () => {
    expect(bookSession({ durationMs: HOUR, activeCpuMs: HOUR, deadlineWallMs: null }).micros).toBe(212_800);
  });

  it('books at worst case when the CPU is unknown: 100 percent of the vCPUs', () => {
    expect(bookSession({ durationMs: HOUR, activeCpuMs: null, deadlineWallMs: null })).toEqual({ micros: 340_800, worstCase: true });
    expect(WORST_CASE_CPU_SHARE).toBe(1);
  });

  it('books wall time up to the deadline when the duration is unknown', () => {
    expect(bookSession({ durationMs: null, activeCpuMs: null, deadlineWallMs: HOUR })).toEqual({ micros: 340_800, worstCase: true });
  });

  it('books at least one minute, as the provider bills a one minute minimum', () => {
    expect(bookSession({ durationMs: 2000, activeCpuMs: 0, deadlineWallMs: null }).micros).toBe(Math.round(84_800 / 60));
  });

  it('is zero worth nothing only when there is nothing to book', () => {
    expect(bookSession({ durationMs: null, activeCpuMs: null, deadlineWallMs: null })).toEqual({ micros: 0, worstCase: true });
  });
});

describe('a session still running', () => {
  it('accrues at worst case from its start to now', () => {
    expect(runningCost({ startedAtMs: 0, provider: ProviderKind.Vercel }, HOUR)).toBe(340_800);
  });
});

describe('a session still running on Agent37', () => {
  it('costs what Agent37 charges, not what Vercel charges: six hours are about ten cents', () => {
    const hours6 = 6 * HOUR;

    const agent37 = runningCost({ startedAtMs: 0, provider: ProviderKind.Agent37 }, hours6);

    expect(agent37).toBeGreaterThan(90_000);
    expect(agent37).toBeLessThan(110_000);
    expect(runningCost({ startedAtMs: 0, provider: ProviderKind.Vercel }, hours6)).toBeGreaterThan(agent37 * 10);
  });
});

describe('snapshots', () => {
  it('cost 8 cents per gigabyte month, shared across thirty days', () => {
    expect(snapshotMicrosPerDay(1_000_000_000)).toBe(Math.round(80_000 / 30));
    expect(snapshotMicrosPerDay(0)).toBe(0);
    expect(snapshotMicrosPerDay(null)).toBe(0);
  });
});

describe('a session on Agent37, billed by wall time on a full VM', () => {
  it('costs the same whatever the CPU did, and is never a worst case once the duration is known', () => {
    const idle = bookSession({ durationMs: HOUR, activeCpuMs: 0, deadlineWallMs: null }, ProviderKind.Agent37);
    const busy = bookSession({ durationMs: HOUR, activeCpuMs: null, deadlineWallMs: null }, ProviderKind.Agent37);

    expect(idle).toEqual({ micros: 16_164, worstCase: false });
    expect(busy).toEqual(idle);
  });
});

describe('what an hour costs at 2 vCPU and 4 GB', () => {
  it.each([
    [ProviderKind.Vercel, 0.25, 148_800],
    [ProviderKind.Vercel, 1, 340_800],
    [ProviderKind.Agent37, 0.25, 16_164],
    [ProviderKind.Agent37, 1, 16_164]
  ])('%s at %s of CPU is %s micros', (kind, share, micros) => {
    expect(hourMicros(kind, share)).toBe(micros);
  });
});
