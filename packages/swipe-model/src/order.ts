import { single, type DeckCard, type SwipeCard } from './card';
import { KIND_RULES, type CardKind } from './kind-rules';

export type Hush = { agents: string[]; kinds: CardKind[] };

export const NO_HUSH: Hush = { agents: [], kinds: [] };

const byImportance = (a: SwipeCard, b: SwipeCard): number => KIND_RULES[a.kind].tier - KIND_RULES[b.kind].tier || a.at - b.at;

const sameGroup = (a: SwipeCard, b: SwipeCard): boolean => a.kind === b.kind && a.groupKey === b.groupKey;

const heard = (hush: Hush) => (card: SwipeCard): boolean => !hush.agents.includes(card.agent) && !hush.kinds.includes(card.kind);

export function orderDeck(cards: SwipeCard[], hush: Hush = NO_HUSH): DeckCard[] {
  const deck: DeckCard[] = [];

  for (const card of cards.filter(heard(hush)).sort(byImportance)) {
    const mate = KIND_RULES[card.kind].groupable ? deck.find((held) => sameGroup(held, card)) : undefined;
    if (!mate) {
      deck.push(single(card));
      continue;
    }

    mate.members.push(card.id);
  }

  return deck;
}

export const allLabel = (card: DeckCard): string | null => (card.members.length > 1 ? `all ${card.members.length}` : null);

export const readyLine = (count: number): string | null => (count === 0 ? null : `${count} ${count === 1 ? 'thing' : 'things'} ready for you`);
