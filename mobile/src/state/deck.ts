import { CardKind, ProposalState, Verdict, type Proposal } from '../transport/types';

export type Held = { card: Proposal; verdict: Verdict.Accept | Verdict.Discard };

export type Settled = { card: Proposal; verdict: Verdict; say?: string };

export type Deck = { cards: Proposal[]; later: string[]; gone: string[]; held: Held | null; done: number; trouble: string | null };

export const emptyDeck: Deck = { cards: [], later: [], gone: [], held: null, done: 0, trouble: null };

const inView = (card: Proposal, project: string | null): boolean => card.kind === CardKind.Run || project === null || card.project === project;

const indexIn = (order: string[], card: Proposal): number => order.indexOf(card.id);

export function loaded(deck: Deck, fetched: Proposal[], project: string | null): Deck {
  const waiting = fetched.filter((card) => card.state === ProposalState.Ready && inView(card, project) && !deck.gone.includes(card.id));
  const fresh = waiting.filter((card) => indexIn(deck.later, card) === -1);
  const later = waiting.filter((card) => indexIn(deck.later, card) !== -1).sort((a, b) => indexIn(deck.later, a) - indexIn(deck.later, b));
  const cards = [...fresh, ...later];

  return { ...deck, cards, done: cards.length === 0 && deck.held === null ? 0 : deck.done };
}

export const count = (deck: Deck): number => deck.cards.length;

export const progress = (deck: Deck): number => (deck.cards.length === 0 ? 0 : (deck.done + 1) / (deck.done + deck.cards.length));

const IMMEDIATE = [Verdict.Another, Verdict.Tweak];

export function decide(deck: Deck, verdict: Verdict, say?: string): { deck: Deck; settle: Settled[] } {
  const [top, ...rest] = deck.cards;
  if (!top) {
    return { deck, settle: [] };
  }

  const earlier: Settled[] = deck.held ? [deck.held] : [];
  const next = { ...deck, cards: rest, gone: [...deck.gone, top.id], done: deck.done + 1, trouble: null };

  if (IMMEDIATE.includes(verdict)) {
    return { deck: { ...next, held: null }, settle: [...earlier, { card: top, verdict, say }] };
  }

  return { deck: { ...next, held: { card: top, verdict: verdict as Held['verdict'] } }, settle: earlier };
}

export function settleHeld(deck: Deck): { deck: Deck; settle: Settled[] } {
  return { deck: { ...deck, held: null }, settle: deck.held ? [deck.held] : [] };
}

const withdrawn = (deck: Deck, card: Proposal): Deck => ({ ...deck, cards: [card, ...deck.cards.filter((each) => each.id !== card.id)], gone: deck.gone.filter((id) => id !== card.id), done: Math.max(0, deck.done - 1) });

export function undo(deck: Deck): Deck {
  return deck.held ? { ...withdrawn(deck, deck.held.card), held: null } : deck;
}

export const failed = (deck: Deck, card: Proposal, reason: string): Deck => ({ ...withdrawn(deck, card), trouble: reason });

export function defer(deck: Deck): Deck {
  const [top, ...rest] = deck.cards;
  if (!top || rest.length === 0) {
    return deck;
  }

  return { ...deck, cards: [...rest, top], later: [...deck.later.filter((id) => id !== top.id), top.id] };
}
