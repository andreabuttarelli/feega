import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CardKind, Decision, Step, UndoStep, orderDeck, type DeckCard } from '../../../packages/swipe-model/src';
import { useApp } from '../app-state';
import { chunkedStorage } from '../auth/secure-chunks';
import { matchesFocus } from '../notify/push-link';
import { persisted } from '../persisted';
import { cardOf, waiting } from '../swipes/cards';
import { Inbox } from '../swipes/inbox';
import { Pending } from '../swipes/pending';
import { heldPort, type HeldPort } from '../swipes/port';
import { InboxMark, Unreachable, Verdict, type Proposal } from '../transport/types';
import { rememberVoices } from './use-team';

export const UNDO_WINDOW_MS = 4000;
const POLL_MS = 15_000;
const QUEUED = 'Your answer goes out when your computer is back.';
const PENDING_KEY = 'feega.swipes.pending';

const chunked = chunkedStorage(persisted);
let pendingOpened: Promise<Pending> | null = null;

const openPending = (): Promise<Pending> => (pendingOpened ??= Pending.open({ load: () => chunked.getItem(PENDING_KEY), save: (text) => chunked.setItem(PENDING_KEY, text) }));

type Shown = {
  items: DeckCard[];
  waiting: number;
  undecided: number;
  ready: boolean;
  confirmingId: string | null;
  undoBy: number | null;
  trouble: string | null;
  findCard: (id: string) => DeckCard | undefined;
  proposalOf: (id: string) => Proposal | undefined;
  chatOf: (card: DeckCard) => string | null;
  decide: (id: string, decision: Decision) => Step;
  confirm: (id: string) => Step;
  cancel: () => void;
  undo: () => void;
  neverAgain: (id: string) => void;
  seen: (id: string) => void;
  say: (id: string, text: string) => Promise<boolean>;
  dismissTrouble: () => void;
};

const NOTHING: Shown = {
  items: [],
  waiting: 0,
  undecided: 0,
  ready: false,
  confirmingId: null,
  undoBy: null,
  trouble: null,
  findCard: () => undefined,
  proposalOf: () => undefined,
  chatOf: () => null,
  decide: () => Step.Nothing,
  confirm: () => Step.Nothing,
  cancel: () => undefined,
  undo: () => undefined,
  neverAgain: () => undefined,
  seen: () => undefined,
  say: async () => false,
  dismissTrouble: () => undefined
};

const DeckContext = createContext<Shown>(NOTHING);

export const useDeck = (): Shown => useContext(DeckContext);

const signatureOf = (cards: DeckCard[]): string => cards.map((card) => `${card.id}:${card.title}:${card.members.join('+')}`).join('|');

const stateOf = (held: Inbox): string => `${signatureOf(held.items())}#${held.later().join('|')}`;

export function DeckProvider({ children }: { children: ReactNode }) {
  const { transport, project, connected } = useApp();
  const [version, render] = useState(0);
  const [trouble, setTrouble] = useState<string | null>(null);
  const rows = useRef<Proposal[]>([]);
  const decided = useRef(new Set<string>());
  const moved = useRef(new Map<string, boolean>());
  const windows = useRef<number[]>([]);
  const inbox = useRef<Inbox | null>(null);
  const port = useRef<HeldPort | null>(null);

  const open = useCallback((): DeckCard[] => orderDeck(waiting(rows.current, project).filter((row) => !decided.current.has(row.id)).map(cardOf)), [project]);

  const sync = useCallback(() => {
    const fresh = open();
    const isLater = (id: string) => moved.current.get(id) ?? rows.current.find((row) => row.id === id)?.later ?? false;
    const later = fresh.filter((card) => card.members.every(isLater)).map((card) => card.id);
    const held = inbox.current;
    if (!held) {
      if (!port.current) {
        return;
      }

      inbox.current = new Inbox(fresh, port.current, later);
      render((n) => n + 1);

      return;
    }

    const before = stateOf(held);
    held.sync(fresh, later);
    if (stateOf(held) !== before) {
      render((n) => n + 1);
    }
  }, [open]);

  const markLater = useCallback(
    (ids: string[], later: boolean) => {
      ids.forEach((id) => moved.current.set(id, later));
      void transport.mark?.(ids, later ? InboxMark.Later : InboxMark.Now).catch(() => undefined);
    },
    [transport]
  );

  const settleMarks = useCallback(() => {
    for (const [id, later] of moved.current) {
      const row = rows.current.find((each) => each.id === id);
      if (!row || (row.later ?? false) === later) {
        moved.current.delete(id);
        continue;
      }

      markLater([id], later);
    }
  }, [markLater]);

  const refresh = useCallback(async () => {
    const [fetched, threads] = await Promise.all([transport.proposals().catch(() => null), transport.listThreads().catch(() => [])]);
    rememberVoices(threads);
    if (!fetched) {
      return;
    }

    rows.current = fetched;
    settleMarks();
    void port.current?.redeliver(new Set(fetched.map((row) => row.id)));
    sync();
  }, [transport, sync, settleMarks]);

  useEffect(() => {
    if (inbox.current) {
      sync();
    }
  }, [project, sync]);

  useEffect(() => {
    port.current?.flushAll();
    inbox.current = null;
    if (!connected) {
      port.current = null;
      render((n) => n + 1);

      return;
    }

    let poll: ReturnType<typeof setInterval> | undefined;
    let alive = true;
    const unwatch = transport.watchProposals?.(() => void refresh());
    void openPending().then((pending) => {
      if (!alive) {
        return;
      }

      pending.all().forEach((row) => decided.current.add(row.id));
      port.current = heldPort({
        windowMs: UNDO_WINDOW_MS,
        pending,
        send: (id, verdict, say) => transport.decide(id, verdict, say).then(() => void refresh()),
        onTrouble: (id, reason) => {
          decided.current.delete(id);
          setTrouble(reason);
          sync();
        },
        onChange: () => undefined
      });
      void refresh();
      poll = setInterval(() => void refresh(), POLL_MS);
    });

    return () => {
      alive = false;
      unwatch?.();
      clearInterval(poll);
    };
  }, [connected, transport, refresh, sync]);

  useEffect(() => {
    const leaving = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        port.current?.flushAll();
      }
    });

    return () => leaving.remove();
  }, []);

  const shown = useMemo<Shown>(() => {
    const held = inbox.current;
    if (!held) {
      return NOTHING;
    }

    const items = held.items();
    const after = () => render((n) => n + 1);
    const arm = () => {
      windows.current.push(Date.now() + UNDO_WINDOW_MS);
      setTimeout(after, UNDO_WINDOW_MS);
    };
    const undoBy = windows.current.at(-1) ?? 0;

    return {
      items,
      waiting: held.waiting(),
      undecided: items.length,
      ready: true,
      confirmingId: held.confirmingId(),
      undoBy: held.canUndo() && undoBy > Date.now() ? undoBy : null,
      trouble,
      findCard: (id) => held.find(id),
      proposalOf: (id) => rows.current.find((row) => row.id === id || matchesFocus([row.id], id)),
      chatOf: (card) => rows.current.find((row) => card.members.includes(row.id) && row.chat)?.chat ?? null,
      decide: (id, decision) => {
        const card = held.find(id);
        const step = held.decide(id, decision);
        if (step === Step.Moved) {
          arm();
          if (card && decision !== Decision.Change && decision !== Decision.Later) {
            card.members.forEach((memberId) => decided.current.add(memberId));
          }
          if (card && decision === Decision.Later) {
            markLater(card.members, true);
          }
        }
        after();

        return step;
      },
      confirm: (id) => {
        const card = held.find(id);
        const step = held.confirm(id);
        if (step === Step.Moved) {
          arm();
          card?.members.forEach((memberId) => decided.current.add(memberId));
        }
        after();

        return step;
      },
      cancel: () => (held.cancel(), after()),
      undo: () => {
        const before = held.later();
        void held.undo().then((step) => {
          if (step === UndoStep.Undone) {
            const back = before.filter((id) => !held.later().includes(id)).flatMap((id) => held.find(id)?.members ?? []);
            back.length > 0 && markLater(back, false);
            windows.current.pop();
            held.items().forEach((card) => card.members.forEach((memberId) => decided.current.delete(memberId)));
          }
          after();
        });
      },
      neverAgain: (id) => {
        const card = held.remove(id);
        if (!card) {
          return;
        }

        card.members.forEach((memberId) => decided.current.add(memberId));
        after();
        card.members.forEach((memberId, index) =>
          transport.decide(memberId, index === 0 ? Verdict.Never : Verdict.Discard, card.title).then(
            () => void refresh(),
            (error: Error) => {
              decided.current.delete(memberId);
              setTrouble(error.message);
              sync();
            }
          )
        );
      },
      seen: (id) => {
        const card = held.find(id);
        card && void transport.mark?.(card.members, InboxMark.Seen).catch(() => undefined);
      },
      say: async (id, text) => {
        const card = held.find(id);
        if (!card || !text.trim()) {
          return false;
        }

        const first = card.members[0];
        try {
          await transport.decide(first, Verdict.Reply, text.trim());
        } catch (error) {
          if (error instanceof Unreachable && card.kind === CardKind.Offer) {
            (await openPending()).add(first, Verdict.Reply, text.trim());
            held.remove(id);
            decided.current.add(first);
            setTrouble(QUEUED);
            after();

            return true;
          }
          setTrouble((error as Error).message);

          return false;
        }

        if (card.kind === CardKind.Offer) {
          held.remove(id);
          decided.current.add(first);
          after();
        }
        void refresh();

        return true;
      },
      dismissTrouble: () => setTrouble(null)
    };
  }, [trouble, transport, refresh, sync, markLater, version]);

  return <DeckContext.Provider value={shown}>{children}</DeckContext.Provider>;
}
