import { Decision, type DeckCard, type DeckPort, type Outcome } from '../../../packages/swipe-model/src';
import { Unreachable, Verdict } from '../transport/types';
import type { Pending } from './pending';

const SENT_OUT = 'It was already applied';

const VERDICT_OF: Partial<Record<Decision, Verdict>> = {
  [Decision.Yes]: Verdict.Accept,
  [Decision.No]: Verdict.Discard
};

type Deps = {
  windowMs: number;
  pending: Pending;
  send: (id: string, verdict: Verdict, say?: string) => Promise<void>;
  onTrouble: (id: string, reason: string) => void;
  onChange: (card: DeckCard) => void;
};

export type HeldPort = DeckPort & { flushAll: () => void; redeliver: (listed: Set<string>) => Promise<void> };

export function heldPort({ windowMs, pending, send, onTrouble, onChange }: Deps): HeldPort {
  const held = new Map<string, { timer: ReturnType<typeof setTimeout>; members: string[]; verdict: Verdict }>();
  const inFlight = new Set<string>();

  const deliver = async (id: string, verdict: Verdict, say?: string): Promise<void> => {
    if (inFlight.has(id)) {
      return;
    }

    inFlight.add(id);
    await send(id, verdict, say)
      .then(() => pending.remove(id))
      .catch((error: Error) => {
        if (error instanceof Unreachable) {
          return;
        }

        pending.remove(id);
        onTrouble(id, error.message);
      })
      .finally(() => inFlight.delete(id));
  };

  const sendAll = (cardId: string) => {
    const entry = held.get(cardId);
    if (!entry) {
      return;
    }

    clearTimeout(entry.timer);
    held.delete(cardId);
    entry.members.forEach((id) => void deliver(id, entry.verdict));
  };

  return {
    run: async (card, decision): Promise<Outcome> => {
      const verdict = VERDICT_OF[decision];
      if (verdict) {
        card.members.forEach((id) => pending.add(id, verdict));
        held.set(card.id, { timer: setTimeout(() => sendAll(card.id), windowMs), members: card.members, verdict });
      }

      return { ok: true };
    },
    revert: async (card): Promise<Outcome> => {
      const entry = held.get(card.id);
      if (!entry) {
        return { ok: false, reason: SENT_OUT };
      }

      clearTimeout(entry.timer);
      held.delete(card.id);
      entry.members.forEach((id) => pending.remove(id));

      return { ok: true };
    },
    change: onChange,
    flushAll: () => [...held.keys()].forEach(sendAll),
    redeliver: async (listed) => {
      const inWindow = new Set([...held.values()].flatMap((entry) => entry.members));
      const waiting = pending.all().filter((row) => !inWindow.has(row.id));

      await Promise.all(waiting.filter((row) => listed.has(row.id)).map((row) => deliver(row.id, row.verdict, row.say)));
    }
  };
}
