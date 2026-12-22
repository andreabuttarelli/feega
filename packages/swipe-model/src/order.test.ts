import { describe, expect, it } from 'vitest';
import type { SwipeCard } from './card';
import { CardKind } from './kind-rules';
import { allLabel, orderDeck, readyLine } from './order';

const card = (id: string, kind: CardKind, at: number, over: Partial<SwipeCard> = {}): SwipeCard => ({
  id,
  kind,
  agent: 'Mira',
  title: id,
  why: 'why',
  at,
  groupKey: id,
  yesLabel: 'Yes',
  preview: { kind: CardKind.Problem, screen: '/', broke: '', fix: '' } as SwipeCard['preview'],
  ...over
});

describe('orderDeck', () => {
  it('puts broken first, then waiting on the person, then ideas', () => {
    const deck = orderDeck([card('idea', CardKind.PageChange, 1), card('work', CardKind.AgentWork, 2), card('broken', CardKind.Problem, 3)]);

    expect(deck.map((c) => c.id)).toEqual(['broken', 'work', 'idea']);
  });

  it('keeps the oldest first inside a tier', () => {
    const deck = orderDeck([card('b', CardKind.PageChange, 20), card('a', CardKind.ContentChange, 10)]);

    expect(deck.map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('groups equal cards into one with all of them as members', () => {
    const deck = orderDeck([
      card('a', CardKind.PageChange, 1, { groupKey: 'hero' }),
      card('b', CardKind.PageChange, 2, { groupKey: 'hero' }),
      card('c', CardKind.PageChange, 3, { groupKey: 'hero' })
    ]);

    expect(deck).toHaveLength(1);
    expect(deck[0].members).toEqual(['a', 'b', 'c']);
    expect(allLabel(deck[0])).toBe('all 3');
  });

  it('never groups what leaves the computer', () => {
    const deck = orderDeck([card('a', CardKind.Outside, 1, { groupKey: 'mail' }), card('b', CardKind.Outside, 2, { groupKey: 'mail' })]);

    expect(deck).toHaveLength(2);
    expect(allLabel(deck[0])).toBeNull();
  });

  it('does not invent cards: nothing in, nothing out', () => {
    expect(orderDeck([])).toEqual([]);
    expect(readyLine(0)).toBeNull();
  });

  it('says how many things are ready', () => {
    expect(readyLine(1)).toBe('1 thing ready for you');
    expect(readyLine(4)).toBe('4 things ready for you');
  });

  it('leaves out a hushed agent and a hushed kind', () => {
    const cards = [card('a', CardKind.PageChange, 1, { agent: 'Mira' }), card('b', CardKind.PageChange, 2, { agent: 'Ode' }), card('c', CardKind.Problem, 3, { agent: 'Ode' })];

    expect(orderDeck(cards, { agents: ['Mira'], kinds: [] }).map((c) => c.id)).toEqual(['c', 'b']);
    expect(orderDeck(cards, { agents: [], kinds: [CardKind.Problem] }).map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('puts an offer after what is broken and waiting', () => {
    const deck = orderDeck([card('offer', CardKind.Offer, 1), card('work', CardKind.AgentWork, 2)]);

    expect(deck.map((c) => c.id)).toEqual(['work', 'offer']);
  });
});
