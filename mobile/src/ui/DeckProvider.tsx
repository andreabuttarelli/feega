import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../app-state';
import { count, decide, defer, emptyDeck, failed, loaded, progress, settleHeld, show, undo, type Deck, type Held, type Settled } from '../state/deck';
import { Verdict } from '../transport/types';

const UNDO_WINDOW_MS = 4000;
const POLL_MS = 5000;

type Shown = { deck: Deck; waiting: number; progress: number; held: Held | null; trouble: string | null; decide: (verdict: Verdict, say?: string) => void; defer: () => void; show: (id: string) => void; undo: () => void; dismissTrouble: () => void };

const NOTHING: Shown = { deck: emptyDeck, waiting: 0, progress: 0, held: null, trouble: null, decide: () => undefined, defer: () => undefined, show: () => undefined, undo: () => undefined, dismissTrouble: () => undefined };

const DeckContext = createContext<Shown>(NOTHING);

export const useDeck = (): Shown => useContext(DeckContext);

export function DeckProvider({ children }: { children: ReactNode }) {
  const { transport, project, connected, demo } = useApp();
  const hasSource = connected || demo;
  const [deck, setDeck] = useState<Deck>(emptyDeck);
  const live = useRef(deck);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const keep = useCallback((next: Deck) => {
    live.current = next;
    setDeck(next);
  }, []);

  const refresh = useCallback(async () => {
    const fetched = await transport.proposals().catch(() => null);
    fetched && keep(loaded(live.current, fetched, project));
  }, [transport, project, keep]);

  const send = useCallback(
    (settle: Settled[]) =>
      settle.forEach(({ card, verdict, say }) =>
        transport.decide(card.id, verdict, say).then(
          () => void refresh(),
          (error: Error) => keep(failed(live.current, card, error.message))
        )
      ),
    [transport, refresh, keep]
  );

  const stopTimer = () => timer.current && clearTimeout(timer.current);

  const settleNow = useCallback(() => {
    stopTimer();
    const out = settleHeld(live.current);
    keep(out.deck);
    send(out.settle);
  }, [keep, send]);

  useEffect(() => {
    keep(emptyDeck);
    if (!hasSource) {
      return;
    }

    void refresh();
    const poll = setInterval(() => void refresh(), POLL_MS);

    return () => clearInterval(poll);
  }, [hasSource, refresh, keep]);

  useEffect(() => () => settleNow(), [settleNow]);

  const shown = useMemo<Shown>(
    () => ({
      deck,
      waiting: count(deck),
      progress: progress(deck),
      held: deck.held,
      trouble: deck.trouble,
      decide: (verdict, say) => {
        stopTimer();
        const out = decide(live.current, verdict, say);
        keep(out.deck);
        send(out.settle);
        out.deck.held && (timer.current = setTimeout(settleNow, UNDO_WINDOW_MS));
      },
      defer: () => keep(defer(live.current)),
      show: (id) => keep(show(live.current, id)),
      undo: () => {
        stopTimer();
        keep(undo(live.current));
      },
      dismissTrouble: () => keep({ ...live.current, trouble: null })
    }),
    [deck, keep, send, settleNow]
  );

  return <DeckContext.Provider value={shown}>{children}</DeckContext.Provider>;
}
