import { describe, expect, it } from 'vitest';
import { Standing } from './global-cap';
import { spendGate, type SpendSources } from './global-gate';

const MICROS = 1_000_000;
const HOUR = 3_600_000;
const NOW = 1_000 * HOUR;
const caps = { dailyMicros: 10 * MICROS, monthlyMicros: 100 * MICROS };

const sources = (over: Partial<SpendSources> = {}): SpendSources => ({
  machines: async () => [{ startedAtMs: NOW - 2 * HOUR, stoppedAtMs: NOW - HOUR, costMicros: 3 * MICROS }],
  ai: async () => [{ atMs: NOW - 30 * 60_000, micros: 2 * MICROS }, { atMs: NOW - 5 * HOUR, micros: 1 * MICROS }],
  ...over
});

const gateOf = (given: SpendSources, now = () => NOW) => spendGate({ caps, sources: given, nowMs: now, cacheMs: 60_000 });

describe('spendGate', () => {
  it('adds machine cost and AI cost per hour, day and month', async () => {
    const { spend } = await gateOf(sources()).read();

    expect(spend).toEqual({ hourMicros: 2 * MICROS, dayMicros: 6 * MICROS, monthMicros: 6 * MICROS });
  });

  it('is full once machines and AI together pass the daily cap', async () => {
    const { standing } = await gateOf(sources({ ai: async () => [{ atMs: NOW - 1, micros: 7 * MICROS }] })).read();

    expect(standing).toBe(Standing.Full);
  });

  it('is full when the AI spend cannot be read', async () => {
    expect((await gateOf(sources({ ai: async () => null })).read()).standing).toBe(Standing.Full);
  });

  it('reads the sources once inside the cache window', async () => {
    let reads = 0;
    let at = NOW;
    const gate = gateOf(sources({ machines: async () => (reads++, []) }), () => at);

    await gate.read();
    at += 30_000;
    await gate.read();
    at += 31_000;
    await gate.read();

    expect(reads).toBe(2);
  });
});
