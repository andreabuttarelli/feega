import { ProviderKind } from '../cloud-sandbox/provider';
import { describe, expect, it } from 'vitest';
import { Standing } from './global-cap';
import { spendGate, type SpendSources } from './global-gate';

const MICROS = 1_000_000;
const HOUR = 3_600_000;
const NOW = 1_000 * HOUR;
const caps = { dailyMicros: 10 * MICROS, monthlyMicros: 100 * MICROS };

const sources = (over: Partial<SpendSources> = {}): SpendSources => ({
  machines: async () => [{ provider: ProviderKind.Vercel, orgId: 'free', startedAtMs: NOW - 2 * HOUR, stoppedAtMs: NOW - HOUR, costMicros: 3 * MICROS }],
  ai: async () => [{ orgId: 'free', atMs: NOW - 30 * 60_000, micros: 2 * MICROS }, { orgId: 'free', atMs: NOW - 5 * HOUR, micros: 1 * MICROS }],
  paidOrgs: async () => new Set<string>(),
  ...over
});

const gateOf = (given: SpendSources, now = () => NOW) => spendGate({ caps, sources: given, nowMs: now, cacheMs: 60_000 });

describe('spendGate', () => {
  it('adds machine cost and AI cost per hour, day and month', async () => {
    const { spend } = await gateOf(sources()).read();

    expect(spend).toEqual({ hourMicros: 2 * MICROS, dayMicros: 6 * MICROS, monthMicros: 6 * MICROS });
  });

  it('is full once machines and AI together pass the daily cap', async () => {
    const { standing } = await gateOf(sources({ ai: async () => [{ orgId: 'free', atMs: NOW - 1, micros: 7 * MICROS }] })).read();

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

  it('does not count against the caps what a team with purchased credits spends, and reports it apart', async () => {
    const reading = await gateOf(
      sources({
        machines: async () => [{ provider: ProviderKind.Vercel, orgId: 'buyer', startedAtMs: NOW - 2 * HOUR, stoppedAtMs: NOW - HOUR, costMicros: 40 * MICROS }],
        ai: async () => [{ orgId: 'buyer', atMs: NOW - 10, micros: 20 * MICROS }, { orgId: 'free', atMs: NOW - 10, micros: 1 * MICROS }],
        paidOrgs: async () => new Set(['buyer'])
      })
    ).read();

    expect(reading.spend).toEqual({ hourMicros: MICROS, dayMicros: MICROS, monthMicros: MICROS });
    expect(reading.paidDayMicros).toBe(60 * MICROS);
    expect(reading.standing).toBe(Standing.Open);
  });

  it('counts everything against the caps when the paying teams cannot be read', async () => {
    const reading = await gateOf(sources({ ai: async () => [{ orgId: 'buyer', atMs: NOW - 10, micros: 20 * MICROS }], paidOrgs: async () => null })).read();

    expect(reading.standing).toBe(Standing.Full);
    expect(reading.paidDayMicros).toBe(0);
  });
});
