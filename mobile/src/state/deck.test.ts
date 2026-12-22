import { describe, expect, it } from 'vitest';
import { CardKind, ProposalState, Verdict, type Proposal } from '../transport/types';
import { count, decide, defer, emptyDeck, failed, loaded, progress, settleHeld, show, undo, type Deck } from './deck';

const card = (id: string, over: Partial<Proposal> = {}): Proposal => ({ id, kind: CardKind.Proposal, chat: null, files: 1, added: 1, removed: 0, agent: 'Designer', title: id, route: '/', summary: id, paths: [], pr: null, note: null, state: ProposalState.Ready, beforeUrl: '', afterUrl: '', project: 'site', ...over });

const deckOf = (...ids: string[]): Deck => loaded(emptyDeck, ids.map((id) => card(id)), null);

const ids = (deck: Deck) => deck.cards.map((each) => each.id);

describe('loading the deck', () => {
  it('keeps the host order and only the cards waiting for a decision', () => {
    const deck = loaded(emptyDeck, [card('a'), card('b', { state: ProposalState.Accepted }), card('c')], null);

    expect(ids(deck)).toEqual(['a', 'c']);
    expect(count(deck)).toBe(2);
  });

  it('shows only the project in view, and always the agent runs', () => {
    const deck = loaded(emptyDeck, [card('a', { project: 'site' }), card('b', { project: 'shop' }), card('r', { kind: CardKind.Run, project: '' })], 'site');

    expect(ids(deck)).toEqual(['a', 'r']);
  });

  it('does not bring back a card the user already decided', () => {
    const first = decide(deckOf('a', 'b'), Verdict.Another).deck;

    expect(ids(loaded(first, [card('a'), card('b')], null))).toEqual(['b']);
  });

  it('keeps the cards the user put off at the back', () => {
    const later = defer(deckOf('a', 'b', 'c'));

    expect(ids(loaded(later, [card('a'), card('b'), card('c'), card('d')], null))).toEqual(['b', 'c', 'd', 'a']);
  });

  it('drops a card the host no longer lists', () => {
    expect(ids(loaded(deckOf('a', 'b'), [card('b')], null))).toEqual(['b']);
  });
});

describe('deciding', () => {
  it('holds an accept for the undo window and sends nothing yet', () => {
    const out = decide(deckOf('a', 'b'), Verdict.Accept);

    expect(ids(out.deck)).toEqual(['b']);
    expect(out.deck.held).toMatchObject({ verdict: Verdict.Accept, card: { id: 'a' } });
    expect(out.settle).toEqual([]);
  });

  it('counts the card out of the deck the moment it is decided', () => {
    expect(count(decide(deckOf('a', 'b'), Verdict.Discard).deck)).toBe(1);
  });

  it('sends the held decision when the next one is made', () => {
    const first = decide(deckOf('a', 'b', 'c'), Verdict.Accept).deck;
    const out = decide(first, Verdict.Discard);

    expect(out.settle).toEqual([{ card: expect.objectContaining({ id: 'a' }), verdict: Verdict.Accept }]);
    expect(out.deck.held).toMatchObject({ verdict: Verdict.Discard, card: { id: 'b' } });
  });

  it.each([Verdict.Another, Verdict.Tweak])('sends %s at once, with nothing to undo', (verdict) => {
    const out = decide(deckOf('a', 'b'), verdict, 'Make it calmer');

    expect(out.settle).toEqual([{ card: expect.objectContaining({ id: 'a' }), verdict, say: 'Make it calmer' }]);
    expect(out.deck.held).toBeNull();
    expect(ids(out.deck)).toEqual(['b']);
  });

  it('does nothing on an empty deck', () => {
    expect(decide(emptyDeck, Verdict.Accept)).toEqual({ deck: emptyDeck, settle: [] });
  });

  it('sends the held decision when the undo window ends', () => {
    const held = decide(deckOf('a'), Verdict.Accept).deck;
    const out = settleHeld(held);

    expect(out.settle).toEqual([{ card: expect.objectContaining({ id: 'a' }), verdict: Verdict.Accept }]);
    expect(out.deck.held).toBeNull();
  });
});

describe('undo', () => {
  it('puts the held card back on top and sends nothing', () => {
    const held = decide(deckOf('a', 'b'), Verdict.Discard).deck;
    const back = undo(held);

    expect(ids(back)).toEqual(['a', 'b']);
    expect(back.held).toBeNull();
    expect(count(back)).toBe(2);
  });

  it('does nothing when nothing is held', () => {
    expect(undo(deckOf('a'))).toEqual(deckOf('a'));
  });

  it('lets a card come back from the host after undo', () => {
    const back = undo(decide(deckOf('a'), Verdict.Accept).deck);

    expect(ids(loaded(back, [card('a')], null))).toEqual(['a']);
  });
});

describe('a decision the computer refused', () => {
  it('puts the card back on top with the reason', () => {
    const settled = settleHeld(decide(deckOf('a', 'b'), Verdict.Accept).deck).deck;
    const back = failed(settled, card('a'), 'The page changed since the proposal was made.');

    expect(ids(back)).toEqual(['a', 'b']);
    expect(back.trouble).toBe('The page changed since the proposal was made.');
  });

  it('lets the card come back from the host', () => {
    const settled = settleHeld(decide(deckOf('a'), Verdict.Accept).deck).deck;
    const back = failed(settled, card('a'), 'x');

    expect(ids(loaded(back, [card('a')], null))).toEqual(['a']);
  });
});

describe('decide later', () => {
  it('moves the top card to the back', () => {
    expect(ids(defer(deckOf('a', 'b', 'c')))).toEqual(['b', 'c', 'a']);
  });

  it('keeps a single card where it is', () => {
    expect(ids(defer(deckOf('a')))).toEqual(['a']);
  });
});

describe('progress', () => {
  it('starts at the first card and fills as cards are decided', () => {
    const deck = deckOf('a', 'b', 'c', 'd');

    expect(progress(deck)).toBe(0.25);
    expect(progress(decide(deck, Verdict.Another).deck)).toBe(0.5);
  });

  it('is empty on an empty deck', () => {
    expect(progress(emptyDeck)).toBe(0);
  });
});

describe('showing one card first', () => {
  it('moves the card to the top and keeps the order of the others', () => {
    expect(show(deckOf('a', 'b', 'c'), 'c').cards.map((one) => one.id)).toEqual(['c', 'a', 'b']);
  });

  it('leaves the deck as it is for a card that is not in it', () => {
    const deck = deckOf('a', 'b');

    expect(show(deck, 'zzz')).toBe(deck);
  });
});

describe('a card shown first stays first when the deck loads again', () => {
  it('keeps it on top through a refresh', () => {
    const shownFirst = show(deckOf('a', 'b', 'c'), 'c');

    expect(ids(loaded(shownFirst, ['a', 'b', 'c'].map((id) => card(id)), null))).toEqual(['c', 'a', 'b']);
  });
});
