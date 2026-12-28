import { describe, expect, it } from 'vitest';
import { CardKind as ModelKind, orderDeck } from '../../../packages/swipe-model/src';
import { CardKind, ProposalState, type Proposal } from '../transport/types';
import { cardOf, shortYes, waiting } from './cards';

const proposal = (id: string, over: Partial<Proposal> = {}): Proposal => ({ id, kind: CardKind.Proposal, chat: null, files: 1, added: 1, removed: 0, agent: 'Designer', title: id, route: '/pricing', summary: id, paths: [], pr: null, note: null, state: ProposalState.Ready, beforeUrl: '', afterUrl: '', project: 'site', ...over });

describe('cards from the phone transport', () => {
  it('a page proposal is a page change grouped by its route', () => {
    const card = cardOf(proposal('a'));

    expect(card.kind).toBe(ModelKind.PageChange);
    expect(card.groupKey).toBe('/pricing');
    expect(card.yesLabel).toBe('Put it live in the code');
  });

  it('a proposal with a brief is decided alone, so nobody says yes to a card they did not read', () => {
    const brief = { asks: 'Keep one button?', onYes: 'The second one goes.', consequences: 'One action.', details: '' };
    const deck = orderDeck([proposal('a', { brief }), proposal('b'), proposal('c')].map(cardOf));

    expect(deck.map((card) => card.members)).toEqual([['a'], ['b', 'c']]);
  });

  it('an agent run is agent work grouped by its agent', () => {
    const card = cardOf(proposal('r', { kind: CardKind.Run, note: 'Done' }));

    expect(card.kind).toBe(ModelKind.AgentWork);
    expect(card.groupKey).toBe('Designer');
  });

  it('keeps the id and the agent so a decision finds the proposal', () => {
    const card = cardOf(proposal('a'));

    expect(card.id).toBe('a');
    expect(card.agent).toBe('Designer');
  });
});

describe('a card from a computer that is away', () => {
  it('says it is waiting for that computer', () => {
    expect(cardOf(proposal('p1', { away: 'Old Mac' })).why).toBe('Waiting for Old Mac');
  });
});

describe('the short label for a tight button', () => {
  it('has one for every kind and never more than two words', () => {
    Object.values(ModelKind).forEach((kind) => expect(shortYes(kind).split(' ').length).toBeLessThanOrEqual(2));
    expect(shortYes(ModelKind.PageChange)).toBe('Apply');
  });
});

describe('what waits for a decision', () => {
  it('drops decided cards', () => {
    const rows = [proposal('a'), proposal('b', { state: ProposalState.Accepted })];

    expect(waiting(rows, null).map((row) => row.id)).toEqual(['a']);
  });

  it('shows only the project in view, and always the agent runs', () => {
    const rows = [proposal('a', { project: 'site' }), proposal('b', { project: 'shop' }), proposal('r', { kind: CardKind.Run, project: '' })];

    expect(waiting(rows, 'site').map((row) => row.id)).toEqual(['a', 'r']);
  });
});
