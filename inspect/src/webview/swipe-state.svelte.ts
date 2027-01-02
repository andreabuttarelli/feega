import type { DeckCard } from '../../../packages/swipe-model/src';

export const swipe = $state<{ open: boolean; picked: string | null; cards: DeckCard[] }>({ open: false, picked: null, cards: [] });

export const openInbox = (picked: string | null = null) => {
  swipe.picked = picked;
  swipe.open = true;
};

export const closeInbox = () => {
  swipe.open = false;
};
