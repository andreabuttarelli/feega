import { Decision, type DeckCard, type DeckPort, type Outcome } from '../../../packages/swipe-model/src';
import { Verdict } from '../transport/types';

const SENT_OUT = 'It was already applied';

const VERDICT_OF: Partial<Record<Decision, Verdict>> = {
  [Decision.Yes]: Verdict.Accept,
  [Decision.No]: Verdict.Discard
};

type Deps = {
  windowMs: number;
  send: (id: string, verdict: Verdict) => Promise<void>;
  onTrouble: (id: string, reason: string) => void;
  onChange: (card: DeckCard) => void;
};

export type HeldPort = DeckPort & { cancelAll: () => string[] };

export function heldPort({ windowMs, send, onTrouble, onChange }: Deps): HeldPort {
  const held = new Map<string, { timer: ReturnType<typeof setTimeout>; members: string[] }>();

  const sendAll = (card: DeckCard, verdict: Verdict) => {
    held.delete(card.id);
    card.members.forEach((id) => send(id, verdict).catch((error: Error) => onTrouble(id, error.message)));
  };

  return {
    run: async (card, decision): Promise<Outcome> => {
      const verdict = VERDICT_OF[decision];
      if (verdict) {
        held.set(card.id, { timer: setTimeout(() => sendAll(card, verdict), windowMs), members: card.members });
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

      return { ok: true };
    },
    change: onChange,
    cancelAll: () => {
      const ids = [...held.values()].flatMap((entry) => entry.members);
      held.forEach((entry) => clearTimeout(entry.timer));
      held.clear();

      return ids;
    }
  };
}
