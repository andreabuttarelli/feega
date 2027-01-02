import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Deck, Decision, Step, UndoStep, orderDeck, type DeckCard } from '../../../packages/swipe-model/src';
import { useApp } from '../app-state';
import { chunkedStorage } from '../auth/secure-chunks';
import { persisted } from '../persisted';
import { matchesFocus } from '../notify/push-link';
import { cardOf, waiting } from '../swipes/cards';
import { Pending } from '../swipes/pending';
import { heldPort, type HeldPort } from '../swipes/port';
import { Verdict, type Proposal } from '../transport/types';

export const UNDO_WINDOW_MS = 4000;
const POLL_MS = 5000;
const PENDING_KEY = 'feega.swipes.pending';

const chunked = chunkedStorage(persisted);
let pendingOpened: Promise<Pending> | null = null;

const openPending = (): Promise<Pending> => (pendingOpened ??= Pending.open({ load: () => chunked.getItem(PENDING_KEY), save: (text) => chunked.setItem(PENDING_KEY, text) }));

type Shown = {
  top: DeckCard | null;
  behind: DeckCard[];
  progress: { done: number; total: number };
  waiting: number;
  undecided: number;
  ready: boolean;
  confirming: boolean;
  undoBy: number | null;
  lastChat: string | null;
  trouble: string | null;
  changing: DeckCard | null;
  proposalOf: (id: string) => Proposal | undefined;
  decide: (decision: Decision) => void;
  neverAgain: () => void;
  confirm: () => void;
  cancel: () => void;
  undo: () => void;
  say: (text: string) => void;
  closeChange: () => void;
  show: (id: string) => void;
  visit: () => void;
  dismissTrouble: () => void;
};

const NOTHING: Shown = {
  top: null,
  behind: [],
  progress: { done: 0, total: 0 },
  waiting: 0,
  undecided: 0,
  ready: false,
  confirming: false,
  undoBy: null,
  lastChat: null,
  trouble: null,
  changing: null,
  proposalOf: () => undefined,
  decide: () => undefined,
  neverAgain: () => undefined,
  confirm: () => undefined,
  cancel: () => undefined,
  undo: () => undefined,
  say: () => undefined,
  closeChange: () => undefined,
  show: () => undefined,
  visit: () => undefined,
  dismissTrouble: () => undefined
};

const DeckContext = createContext<Shown>(NOTHING);

export const useDeck = (): Shown => useContext(DeckContext);

const chatOf = (rows: Proposal[], card: DeckCard): string | null => rows.find((row) => card.members.includes(row.id) && row.chat)?.chat ?? null;

const idsOf = (cards: DeckCard[]): string => cards.flatMap((card) => card.members).sort().join();

export function DeckProvider({ children }: { children: ReactNode }) {
  const { transport, project, connected } = useApp();
  const hasSource = connected;
  const [version, render] = useState(0);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [changing, setChanging] = useState<DeckCard | null>(null);
  const rows = useRef<Proposal[]>([]);
  const decided = useRef(new Set<string>());
  const later = useRef(new Set<string>());
  const front = useRef<string | null>(null);
  const last = useRef<string | null>(null);
  const windows = useRef<number[]>([]);
  const deck = useRef<Deck | null>(null);
  const port = useRef<HeldPort | null>(null);

  const remaining = (): DeckCard[] => {
    const held = deck.current;

    return held ? [...(held.current() ? [held.current() as DeckCard] : []), ...held.upNext()] : [];
  };

  const open = useCallback((): DeckCard[] => orderDeck(waiting(rows.current, project).filter((row) => !decided.current.has(row.id) && !later.current.has(row.id)).map(cardOf)), [project]);

  const rebuild = useCallback(() => {
    const cards = open();
    const first = cards.findIndex((card) => matchesFocus(card.members, front.current));
    const ordered = first > 0 ? [cards[first], ...cards.filter((_, at) => at !== first)] : cards;
    deck.current = new Deck(ordered, port.current as HeldPort);
    render((n) => n + 1);
  }, [open]);

  const show = useCallback(
    (id: string) => {
      front.current = id;
      for (const deferred of [...later.current]) {
        if (matchesFocus([deferred], id)) {
          later.current.delete(deferred);
        }
      }
      if (deck.current) {
        rebuild();
      }
    },
    [rebuild]
  );

  const refresh = useCallback(async () => {
    const fetched = await transport.proposals().catch(() => null);
    if (!fetched) {
      return;
    }

    rows.current = fetched;
    void port.current?.redeliver(new Set(fetched.map((row) => row.id)));
    if (!deck.current || idsOf(open()) !== idsOf(remaining())) {
      rebuild();
    }
  }, [transport, open, rebuild]);

  useEffect(() => {
    port.current?.flushAll();
    deck.current = null;
    if (!hasSource) {
      port.current = null;
      render((n) => n + 1);

      return;
    }

    let poll: ReturnType<typeof setInterval> | undefined;
    let alive = true;
    void openPending().then((pending) => {
      if (!alive) {
        return;
      }

      pending.all().forEach((row) => decided.current.add(row.id));
      port.current = heldPort({
        windowMs: UNDO_WINDOW_MS,
        pending,
        send: (id, verdict) => transport.decide(id, verdict).then(() => void refresh()),
        onTrouble: (id, reason) => {
          decided.current.delete(id);
          setTrouble(reason);
          rebuild();
        },
        onChange: (card) => setChanging(card)
      });
      void refresh();
      poll = setInterval(() => void refresh(), POLL_MS);
    });

    return () => {
      alive = false;
      clearInterval(poll);
    };
  }, [hasSource, transport, refresh]);

  useEffect(() => {
    const leaving = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        port.current?.flushAll();

        return;
      }

      later.current.size > 0 && (later.current.clear(), rebuild());
    });

    return () => leaving.remove();
  }, [rebuild]);

  const shown = useMemo<Shown>(() => {
    const held = deck.current;
    if (!held) {
      return { ...NOTHING, show };
    }

    const top = held.current();
    const mark = (card: DeckCard) => {
      card.members.forEach((id) => decided.current.add(id));
      if (matchesFocus(card.members, front.current)) {
        front.current = null;
      }
    };
    const after = () => render((n) => n + 1);
    const arm = () => {
      windows.current.push(Date.now() + UNDO_WINDOW_MS);
      setTimeout(after, UNDO_WINDOW_MS);
    };
    const undoBy = windows.current.at(-1) ?? 0;
    const waitingNow = top ? 1 + held.upNext().length : 0;
    const remember = (card: DeckCard | null) => card && (last.current = chatOf(rows.current, card));

    return {
      top,
      behind: held.upNext(),
      progress: held.progress(),
      waiting: waitingNow,
      undecided: waitingNow + orderDeck(waiting(rows.current, project).filter((row) => later.current.has(row.id)).map(cardOf)).length,
      ready: true,
      confirming: held.confirming(),
      undoBy: held.canUndo() && undoBy > Date.now() ? undoBy : null,
      lastChat: last.current,
      trouble,
      changing,
      proposalOf: (id) => rows.current.find((row) => row.id === id),
      decide: (decision) => {
        const card = held.current();
        const step = held.decide(decision);
        step === Step.Moved && arm();
        card && decision !== Decision.Change && decision !== Decision.Later && step === Step.Moved && (mark(card), remember(card));
        card && decision === Decision.Later && !held.current() && card.members.forEach((id) => later.current.add(id));
        after();
      },
      neverAgain: () => {
        const card = held.current();
        if (!card) {
          return;
        }

        mark(card);
        remember(card);
        card.members.forEach((id, index) =>
          transport
            .decide(id, index === 0 ? Verdict.Never : Verdict.Discard, card.title)
            .then(() => void refresh(), (error: Error) => setTrouble(error.message))
        );
        rebuild();
      },
      confirm: () => {
        const card = held.current();
        held.confirm();
        arm();
        card && (mark(card), remember(card));
        after();
      },
      cancel: () => (held.cancel(), after()),
      undo: () => {
        void held.undo().then((step) => {
          if (step === UndoStep.Undone) {
            last.current = null;
            windows.current.pop();
            remaining().forEach((card) => card.members.forEach((id) => (decided.current.delete(id), later.current.delete(id))));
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
        remember(card);
        card.members.forEach((id) => transport.decide(id, Verdict.Tweak, text).then(() => void refresh(), (error: Error) => setTrouble(error.message)));
        rebuild();
      },
      closeChange: () => setChanging(null),
      show,
      visit: () => {
        later.current.size > 0 && (later.current.clear(), rebuild());
      },
      dismissTrouble: () => setTrouble(null)
    };
  }, [project, trouble, changing, transport, refresh, rebuild, show, version]);

  return <DeckContext.Provider value={shown}>{children}</DeckContext.Provider>;
}
