import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Deck, Decision, Step, UndoStep, orderDeck, type DeckCard } from '../../../packages/swipe-model/src';
import { useApp } from '../app-state';
import { cardOf, waiting } from '../swipes/cards';
import { heldPort, type HeldPort } from '../swipes/port';
import { Verdict, type Proposal } from '../transport/types';

export const UNDO_WINDOW_MS = 4000;
const POLL_MS = 5000;

type Shown = {
  top: DeckCard | null;
  behind: DeckCard[];
  progress: { done: number; total: number };
  waiting: number;
  confirming: boolean;
  canUndo: boolean;
  trouble: string | null;
  changing: DeckCard | null;
  proposalOf: (id: string) => Proposal | undefined;
  decide: (decision: Decision) => void;
  confirm: () => void;
  cancel: () => void;
  undo: () => void;
  say: (text: string) => void;
  closeChange: () => void;
  show: (id: string) => void;
  dismissTrouble: () => void;
};

const NOTHING: Shown = {
  top: null,
  behind: [],
  progress: { done: 0, total: 0 },
  waiting: 0,
  confirming: false,
  canUndo: false,
  trouble: null,
  changing: null,
  proposalOf: () => undefined,
  decide: () => undefined,
  confirm: () => undefined,
  cancel: () => undefined,
  undo: () => undefined,
  say: () => undefined,
  closeChange: () => undefined,
  show: () => undefined,
  dismissTrouble: () => undefined
};

const DeckContext = createContext<Shown>(NOTHING);

export const useDeck = (): Shown => useContext(DeckContext);

const idsOf = (cards: DeckCard[]): string => cards.flatMap((card) => card.members).sort().join();

export function DeckProvider({ children }: { children: ReactNode }) {
  const { transport, project, connected, demo } = useApp();
  const hasSource = connected || demo;
  const [version, render] = useState(0);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [changing, setChanging] = useState<DeckCard | null>(null);
  const rows = useRef<Proposal[]>([]);
  const decided = useRef(new Set<string>());
  const front = useRef<string | null>(null);
  const deck = useRef<Deck | null>(null);
  const port = useRef<HeldPort | null>(null);

  const remaining = (): DeckCard[] => {
    const held = deck.current;

    return held ? [...(held.current() ? [held.current() as DeckCard] : []), ...held.upNext()] : [];
  };

  const rebuild = useCallback(() => {
    const cards = orderDeck(waiting(rows.current, project).filter((row) => !decided.current.has(row.id)).map(cardOf));
    const first = cards.findIndex((card) => card.members.includes(front.current ?? ''));
    const ordered = first > 0 ? [cards[first], ...cards.filter((_, at) => at !== first)] : cards;
    deck.current = new Deck(ordered, port.current as HeldPort);
    render((n) => n + 1);
  }, [project]);

  const refresh = useCallback(async () => {
    const fetched = await transport.proposals().catch(() => null);
    if (!fetched) {
      return;
    }

    rows.current = fetched;
    const next = orderDeck(waiting(fetched, project).filter((row) => !decided.current.has(row.id)).map(cardOf));
    if (!deck.current || idsOf(next) !== idsOf(remaining())) {
      rebuild();
    }
  }, [transport, project, rebuild]);

  useEffect(() => {
    port.current = heldPort({
      windowMs: UNDO_WINDOW_MS,
      send: (id, verdict) => transport.decide(id, verdict).then(() => void refresh()),
      onTrouble: (id, reason) => {
        decided.current.delete(id);
        setTrouble(reason);
        void refresh();
      },
      onChange: (card) => setChanging(card)
    });
    deck.current = null;
    if (!hasSource) {
      render((n) => n + 1);

      return;
    }

    void refresh();
    const poll = setInterval(() => void refresh(), POLL_MS);

    return () => clearInterval(poll);
  }, [hasSource, transport, refresh]);

  useEffect(() => {
    const leaving = AppState.addEventListener('change', (state) => {
      if (state === 'active' || !port.current) {
        return;
      }

      const given = port.current.cancelAll();
      given.forEach((id) => decided.current.delete(id));
      given.length > 0 && rebuild();
    });

    return () => leaving.remove();
  }, [rebuild]);

  const shown = useMemo<Shown>(() => {
    const held = deck.current;
    if (!held) {
      return NOTHING;
    }

    const top = held.current();
    const mark = (card: DeckCard) => card.members.forEach((id) => decided.current.add(id));
    const after = () => render((n) => n + 1);

    return {
      top,
      behind: held.upNext(),
      progress: held.progress(),
      waiting: top ? 1 + held.upNext().length : 0,
      confirming: held.confirming(),
      canUndo: held.canUndo(),
      trouble,
      changing,
      proposalOf: (id) => rows.current.find((row) => row.id === id),
      decide: (decision) => {
        const card = held.current();
        const step = held.decide(decision);
        card && decision !== Decision.Change && decision !== Decision.Later && step === Step.Moved && mark(card);
        after();
      },
      confirm: () => {
        const card = held.current();
        held.confirm();
        card && mark(card);
        after();
      },
      cancel: () => (held.cancel(), after()),
      undo: () => {
        void held.undo().then((step) => {
          if (step === UndoStep.Undone) {
            remaining().forEach((card) => card.members.forEach((id) => decided.current.delete(id)));
          }
          after();
        });
      },
      say: (text) => {
        const card = changing;
        setChanging(null);
        if (!card) {
          return;
        }

        mark(card);
        card.members.forEach((id) => transport.decide(id, Verdict.Tweak, text).then(() => void refresh(), (error: Error) => setTrouble(error.message)));
        rebuild();
      },
      closeChange: () => setChanging(null),
      show: (id) => {
        front.current = id;
        rebuild();
      },
      dismissTrouble: () => setTrouble(null)
    };
  }, [trouble, changing, transport, refresh, rebuild, version]);

  return <DeckContext.Provider value={shown}>{children}</DeckContext.Provider>;
}
