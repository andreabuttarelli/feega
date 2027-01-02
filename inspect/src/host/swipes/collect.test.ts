import { describe, expect, it } from 'vitest';
import { CardKind } from '../../../../packages/swipe-model/src';
import { RunStatus } from '../agent-runs/run-view';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { collectDeck, type Waiting } from './collect';

const proposal = (id: string, route: string): Proposal => ({ id, agent: 'Designer', project: 'site', route, line: `Change ${id}`, variant: id, signal: { kind: 'manual', fingerprint: id }, state: ProposalState.Ready, at: '2026-12-17T10:00:00.000Z' }) as Proposal;

const FRESH = { dismissed: [], hush: { agents: [], kinds: [] } };

const nothing: Waiting = { proposals: [], shapes: {}, runs: [], offers: [], flowFindings: [], designFindings: [], routines: [], outgoing: [], notes: [] };

describe('the deck from everything that waits', () => {
  it('is empty when nothing waits: no card is invented', () => {
    expect(collectDeck(nothing, FRESH, 1)).toEqual([]);
  });

  it('puts a broken run before an idea and groups equal ideas', () => {
    const waiting: Waiting = {
      ...nothing,
      proposals: [proposal('a', '/'), proposal('b', '/')],
      runs: [{ id: 'r', chat: null, agent: 'Designer', branch: 'b', into: null, prompt: 'Pricing', status: RunStatus.Failed, summary: '', plan: [], files: [], conflicts: [], note: 'Build broke', pr: null }]
    };

    const deck = collectDeck(waiting, FRESH, 1);

    expect(deck.map((card) => card.kind)).toEqual([CardKind.Problem, CardKind.PageChange]);
    expect(deck[1].members).toHaveLength(2);
  });

  it('leaves out what the person hushed', () => {
    const waiting: Waiting = { ...nothing, proposals: [proposal('a', '/')] };

    expect(collectDeck(waiting, { ...FRESH, hush: { agents: ['Designer'], kinds: [] } }, 1)).toEqual([]);
  });

  it('leaves out what was dismissed, whatever the group it sat in', () => {
    const waiting: Waiting = { ...nothing, proposals: [proposal('a', '/'), proposal('b', '/')] };

    const deck = collectDeck(waiting, { ...FRESH, dismissed: ['proposal:a'] }, 1);

    expect(deck).toHaveLength(1);
    expect(deck[0].members).toEqual(['proposal:b']);
  });
});
