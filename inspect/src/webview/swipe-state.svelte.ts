import type { DeckCard } from '../../../packages/swipe-model/src';

export enum SwipeView {
  Deck = 'deck',
  Routines = 'routines'
}

export const swipe = $state<{ open: boolean; view: SwipeView; cards: DeckCard[] }>({ open: false, view: SwipeView.Deck, cards: [] });

export const openSwipe = (view: SwipeView = SwipeView.Deck) => {
  swipe.view = view;
  swipe.open = true;
};

export function openRoutines(): void {
  swipe.view = SwipeView.Routines;
  swipe.open = true;
}
