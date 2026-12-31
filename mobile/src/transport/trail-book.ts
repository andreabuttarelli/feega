import { useEffect, useState } from 'react';
import { persisted } from '../persisted';
import { ONE_CHAT } from '../state/one-chat';
import { legOf, modeOf, type LegView } from './trail-leg';
import { isTrail, trailsOf, type Trails } from './trails';

export const TRAIL_KEY = 'feega.trails';

export const book: Trails = trailsOf({
  load: () => persisted.get(TRAIL_KEY),
  save: (text) => persisted.set(TRAIL_KEY, text)
});

let loading: Promise<void> | null = null;

export const loadBook = (): Promise<void> => {
  loading ??= book.load();

  return loading;
};

export function useLeg(id: string): LegView {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!ONE_CHAT || !isTrail(id)) {
      return;
    }

    return book.watch(() => setTick((tick) => tick + 1));
  }, [id]);

  return legOf(book, id, modeOf(ONE_CHAT));
}
