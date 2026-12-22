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

export function heldPort({ windowMs, send, onTrouble, onChange }: Deps): DeckPort {
  const held = new Map<string, ReturnType<typeof setTimeout>>();

  const sendAll = (card: DeckCard, verdict: Verdict) => {
    held.delete(card.id);
    card.members.forEach((id) => send(id, verdict).catch((error: Error) => onTrouble(id, error.message)));
  };

  return {
    run: async (card, decision): Promise<Outcome> => {
      const verdict = VERDICT_OF[decision];
      if (verdict) {
        held.set(card.id, setTimeout(() => sendAll(card, verdict), windowMs));
      }

      return { ok: true };
    },
    revert: async (card): Promise<Outcome> => {
      const timer = held.get(card.id);
      if (!timer) {
        return { ok: false, reason: SENT_OUT };
      }

      clearTimeout(timer);
      held.delete(card.id);

      return { ok: true };
    },
    change: onChange
  };
}
