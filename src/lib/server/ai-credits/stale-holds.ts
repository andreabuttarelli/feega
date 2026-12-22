import { STALE_HOLD_MINUTES } from './abuse-policy';
import type { Closed } from './ledger';
import { creditLedger } from './ledger-db';

export type HoldsReconcile = Closed | { error: string };

export async function closeStaleHolds(): Promise<HoldsReconcile> {
  try {
    return await creditLedger().closeStale(STALE_HOLD_MINUTES);
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'hold reconcile failed' };
  }
}
