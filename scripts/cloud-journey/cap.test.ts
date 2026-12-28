import { describe, expect, it, vi } from 'vitest';
import { COST_CAP_USD, VM_USD_PER_HOUR, capGuard, costCapOf, newLedger, spentUsd } from './agent37-world';

const MINUTE_MS = 60_000;
const MINUTE_USD = VM_USD_PER_HOUR / 60;

const running = (sinceMs: number) => {
  const ledger = newLedger();
  ledger.machines.set('one', { id: 'one', name: 'fj-one', runningSinceMs: sinceMs, billedMin: 0 });

  return ledger;
};

describe('the cost cap of a run', () => {
  it('stays at 1.50 USD unless the environment says otherwise', () => {
    expect(costCapOf(undefined)).toBe(1.5);
    expect(costCapOf('0.012')).toBe(0.012);
    expect(COST_CAP_USD).toBeGreaterThan(0);
  });

  it('refuses a cap that is not a positive number', () => {
    expect(() => costCapOf('cheap')).toThrow();
    expect(() => costCapOf('0')).toThrow();
  });

  it('counts whole billed minutes, rounded up', () => {
    expect(spentUsd(running(0), 1)).toBeCloseTo(MINUTE_USD);
    expect(spentUsd(running(0), MINUTE_MS + 1)).toBeCloseTo(2 * MINUTE_USD);
  });

  it('removes every machine once, before the minute that would pass the cap', async () => {
    let nowMs = 0;
    const ledger = running(0);
    const removeAll = vi.fn(async () => undefined);
    const tick = capGuard({ ledger, capUsd: 2 * MINUTE_USD, nowMs: () => nowMs, removeAll });

    nowMs = MINUTE_MS;
    expect(await tick()).toBe(false);

    nowMs = 2 * MINUTE_MS - 1000;
    expect(await tick()).toBe(true);
    expect(await tick()).toBe(true);
    expect(removeAll).toHaveBeenCalledTimes(1);
    expect(ledger.tripped).toBe(true);
    expect(spentUsd(ledger, 60 * MINUTE_MS)).toBeCloseTo(2 * MINUTE_USD);
  });
});
