import { useCallback, useEffect, useState } from 'react';
import { persisted } from '../persisted';
import { markSeen, SEEN_KEY, withBaseline, type Seen } from '../state/seen';
import type { Thread } from '../transport/types';

let current: Seen = {};
let loaded: Promise<void> | null = null;
const listeners = new Set<(seen: Seen) => void>();

const load = (): Promise<void> => {
  loaded ??= persisted.get(SEEN_KEY).then(
    (text) => void (current = text ? (JSON.parse(text) as Seen) : {}),
    () => undefined
  );

  return loaded;
};

const publish = (next: Seen): void => {
  current = next;
  listeners.forEach((listen) => listen(next));
  void persisted.set(SEEN_KEY, JSON.stringify(next)).catch(() => undefined);
};

export const seeChat = async (id: string, at: number): Promise<void> => {
  await load();
  publish(markSeen(current, id, at));
};

export function useSeen(threads: Thread[]): Seen {
  const [seen, setSeen] = useState<Seen>(current);

  useEffect(() => {
    listeners.add(setSeen);
    void load().then(() => setSeen(current));

    return () => void listeners.delete(setSeen);
  }, []);

  const known = useCallback(() => withBaseline(current, threads), [threads]);

  useEffect(() => {
    if (threads.length === 0) {
      return;
    }

    void load().then(() => {
      const next = known();
      JSON.stringify(next) !== JSON.stringify(current) && publish(next);
    });
  }, [threads, known]);

  return seen;
}
