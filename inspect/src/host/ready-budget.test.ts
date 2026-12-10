import { describe, expect, it } from 'vitest';
import { Framework } from '@feega/dev-run/run-plan';
import { readyBudgetMs, stillStartingLine } from './ready-budget';
import { until, type Probes, type Watched } from './ready';

describe('how long a dev server may take to answer', () => {
  it('gives Angular longer than a default framework', () => {
    expect(readyBudgetMs(Framework.Angular)).toBeGreaterThan(readyBudgetMs(Framework.Vite));
  });

  it('has a budget for every framework', () => {
    for (const framework of Object.values(Framework)) {
      expect(readyBudgetMs(framework)).toBeGreaterThan(0);
    }
  });
});

describe('the line shown while a dev server is still starting', () => {
  it('says so with the elapsed time', () => {
    expect(stillStartingLine(45_000)).toBe('Still starting… 45s');
  });
});

describe('waiting for a dev server', () => {
  it('reports the elapsed time at every interval, and never fails silently', async () => {
    let clock = 0;
    const probes: Probes = { listening: async () => false, ours: async () => false, wait: async () => void (clock += 1000), now: () => clock, timeoutMs: 5000, patience: { everyMs: 2000, still: (ms) => reported.push(ms) } };
    const reported: number[] = [];
    const seen: Watched = { url: null, failed: null };

    const out = await until(5173, { exitCode: null }, seen, probes);

    expect(out).toBeNull();
    expect(reported).toEqual([2000, 4000]);
  });
});
