import type { DeckCard } from '../../../packages/swipe-model/src';
import type { InboxMarks } from '../messages';

export const swipe = $state<{ open: boolean; picked: string | null; cards: DeckCard[]; marks: InboxMarks; loaded: boolean }>({ open: false, picked: null, cards: [], marks: { seen: [], later: [] }, loaded: false });

export const openInbox = (picked: string | null = null) => {
  swipe.picked = picked;
  swipe.open = true;
};

export const closeInbox = () => {
  swipe.open = false;
};
