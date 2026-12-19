export enum Signal {
  PaymentFailed = 'payment_failed',
  TrialEnding = 'trial_ending',
  Revenue = 'revenue'
}

export type SignalRow = { org_id: string; kind: Signal; ref: string; amount: number; currency: string | null };

export type SignalStore = {
  due: () => Promise<SignalRow[]>;
  claim: (row: SignalRow) => Promise<boolean>;
  release: (row: SignalRow) => Promise<void>;
};

export type SignalEffects = Record<Signal, (row: SignalRow) => Promise<void>>;

export type SignalOutcome = { handled: number; duplicate: number; failed: number };

export async function processSignals(store: SignalStore, effects: SignalEffects): Promise<SignalOutcome> {
  const outcome: SignalOutcome = { handled: 0, duplicate: 0, failed: 0 };

  for (const row of await store.due()) {
    const effect = effects[row.kind];
    if (!effect) {
      continue;
    }

    if (!(await store.claim(row))) {
      outcome.duplicate++;
      continue;
    }

    try {
      await effect(row);
      outcome.handled++;
    } catch (e) {
      console.error('[billing-signals] effect failed, the next pass retries', row.kind, row.ref, e);
      await store.release(row);
      outcome.failed++;
    }
  }

  return outcome;
}
