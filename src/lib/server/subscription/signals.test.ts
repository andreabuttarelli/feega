import { describe, expect, it, vi } from 'vitest';
import { processSignals, Signal, type SignalEffects, type SignalRow, type SignalStore } from './signals';

const failed: SignalRow = { org_id: 'org-1', kind: Signal.PaymentFailed, ref: 'in_1', amount: 0, currency: null };
const trial: SignalRow = { org_id: 'org-1', kind: Signal.TrialEnding, ref: 'sub_1:1798000000', amount: 0, currency: null };
const revenue: SignalRow = { org_id: 'org-2', kind: Signal.Revenue, ref: 'in_2', amount: 192.76, currency: 'eur' };

function storeOf(due: SignalRow[]): SignalStore & { claimed: Set<string> } {
  const claimed = new Set<string>();
  const key = (row: SignalRow) => `${row.kind}:${row.ref}`;

  return {
    claimed,
    due: async () => due,
    claim: async (row) => {
      if (claimed.has(key(row))) {
        return false;
      }
      claimed.add(key(row));

      return true;
    },
    release: async (row) => {
      claimed.delete(key(row));
    }
  };
}

const effectsOf = (): { [K in Signal]: ReturnType<typeof vi.fn> } & SignalEffects => ({
  [Signal.PaymentFailed]: vi.fn().mockResolvedValue(undefined),
  [Signal.TrialEnding]: vi.fn().mockResolvedValue(undefined),
  [Signal.Revenue]: vi.fn().mockResolvedValue(undefined)
});

describe('processSignals', () => {
  it('runs each signal once, with its own effect', async () => {
    const effects = effectsOf();

    const outcome = await processSignals(storeOf([failed, trial, revenue]), effects);

    expect(effects[Signal.PaymentFailed]).toHaveBeenCalledWith(failed);
    expect(effects[Signal.TrialEnding]).toHaveBeenCalledWith(trial);
    expect(effects[Signal.Revenue]).toHaveBeenCalledWith(revenue);
    expect(outcome).toEqual({ handled: 3, duplicate: 0, failed: 0 });
  });

  it('a second pass over the same signals does nothing', async () => {
    const store = storeOf([failed, revenue]);
    const effects = effectsOf();

    await processSignals(store, effects);
    const second = await processSignals(store, effects);

    expect(effects[Signal.PaymentFailed]).toHaveBeenCalledTimes(1);
    expect(effects[Signal.Revenue]).toHaveBeenCalledTimes(1);
    expect(second).toEqual({ handled: 0, duplicate: 2, failed: 0 });
  });

  it('a failing effect releases its claim so the next pass retries it, and the others still run', async () => {
    const store = storeOf([failed, revenue]);
    const effects = effectsOf();
    effects[Signal.PaymentFailed].mockRejectedValueOnce(new Error('smtp down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const first = await processSignals(store, effects);
    const second = await processSignals(store, effects);

    expect(first).toEqual({ handled: 1, duplicate: 0, failed: 1 });
    expect(second).toEqual({ handled: 1, duplicate: 1, failed: 0 });
    expect(effects[Signal.PaymentFailed]).toHaveBeenCalledTimes(2);
  });

  it('a kind with no effect is left unclaimed', async () => {
    const store = storeOf([{ ...failed, kind: 'unheard_of' as Signal }]);

    const outcome = await processSignals(store, effectsOf());

    expect(outcome).toEqual({ handled: 0, duplicate: 0, failed: 0 });
    expect(store.claimed.size).toBe(0);
  });
});
