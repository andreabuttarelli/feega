import { useEffect, useState } from 'react';
import { shownSets } from '../state/review';
import { useTransport } from '../transport/context';
import type { DirectionSet } from '../transport/types';

export function useReviews(chat: string | null): DirectionSet[] {
  const transport = useTransport();
  const [sets, setSets] = useState<DirectionSet[]>([]);

  useEffect(() => {
    setSets([]);
    if (chat === null) {
      return;
    }

    return transport.reviews(chat, (heard) => setSets(shownSets(heard)));
  }, [transport, chat]);

  return sets;
}
