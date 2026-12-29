import { Reserve, type Ledger } from '$lib/server/ai-credits/ledger';
import { MILLI, RULES } from './rules';
import { RunState, type ProactiveStore } from './store';

export function cappedLedger<L extends Pick<Ledger, 'reserve' | 'settle' | 'release'>>(ledger: L, store: Pick<ProactiveStore, 'holdAi' | 'settleAi'>, runId: string): L {
  return {
    ...ledger,
    reserve: async (hold) => {
      if (!(await store.holdAi(runId, hold.requestId, hold.credits * MILLI, RULES.aiCreditsPerRun * MILLI))) {
        return Reserve.Insufficient;
      }
      const outcome = await ledger.reserve(hold);
      if (outcome !== Reserve.Ok) {
        await store.settleAi(hold.requestId, 0);
      }

      return outcome;
    },
    settle: async (requestId, millicredits) => {
      const settled = await ledger.settle(requestId, millicredits);
      await store.settleAi(requestId, millicredits);

      return settled;
    },
    release: async (requestId) => {
      await ledger.release(requestId);
      await store.settleAi(requestId, 0);
    }
  };
}

const NONE = 0;

export async function runLedger<L extends Pick<Ledger, 'reserve' | 'settle' | 'release'>>(ledger: L, store: Pick<ProactiveStore, 'holdAi' | 'settleAi' | 'open'>, projectId: string | null, mark: string | null): Promise<L> {
  if (!mark) {
    return ledger;
  }
  const open = projectId ? await store.open(projectId) : [];
  if (open.some((one) => one.id === mark && one.state === RunState.Running)) {
    return cappedLedger(ledger, store, mark);
  }

  return { ...ledger, reserve: async () => Reserve.Insufficient, settle: async () => NONE };
}
