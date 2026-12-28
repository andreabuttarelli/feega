import type { DeckCard } from '../../../packages/swipe-model/src';

export const swipe = $state<{ open: boolean; cards: DeckCard[] }>({ open: false, cards: [] });

export const openSwipe = () => {
  swipe.open = true;
};
