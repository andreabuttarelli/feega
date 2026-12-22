import { describe, expect, it } from 'vitest';
import { FileKind, RunStatus, type RunView } from '../host/agent-runs/run-view';
import { ToHost } from '../messages';
import { deckOf, deferCard, orderCards, proposalContextOf, staleNoteOf, withdrawMessage } from './review-deck';

const run = (id: string): RunView => ({
  id,
  chat: 'c1',
  agent: 'OpenCode',
  branch: `feega/agent-${id}`,
  prompt: id,
  status: RunStatus.Review,
  summary: id,
  plan: [],
  files: [{ path: 'src/App.svelte', kind: FileKind.Modified, diff: null }],
  conflicts: [],
  note: null,
  pr: null
});

const cardsOf = (ids: string[]) => deckOf([], {}, ids.map(run));

describe('deferCard', () => {
  it('appends a newly deferred key to the end', () => {
    expect(deferCard(['run:a'], 'run:b')).toEqual(['run:a', 'run:b']);
  });

  it('moves an already deferred key to the very end', () => {
    expect(deferCard(['run:a', 'run:b', 'run:c'], 'run:a')).toEqual(['run:b', 'run:c', 'run:a']);
  });
});

describe('orderCards', () => {
  it('puts focused cards first when nothing is deferred', () => {
    const ordered = orderCards(cardsOf(['a', 'b', 'c']), [], 'b');

    expect(ordered.map((card) => card.key)).toEqual(['run:b', 'run:a', 'run:c']);
  });

  it('moves deferred cards after non-deferred cards in deferral order', () => {
    const cards = cardsOf(['a', 'b', 'c', 'd']);
    const deferred = deferCard(deferCard([], 'run:c'), 'run:a');
    const ordered = orderCards(cards, deferred, null);

    expect(ordered.map((card) => card.key)).toEqual(['run:b', 'run:d', 'run:c', 'run:a']);
  });

  it('rotates a deferred focused card to the back', () => {
    const ordered = orderCards(cardsOf(['a', 'b', 'c']), ['run:b'], 'b');

    expect(ordered.map((card) => card.key)).toEqual(['run:a', 'run:c', 'run:b']);
  });

  it('moves a re-deferred card to the very end again', () => {
    const cards = cardsOf(['a', 'b', 'c']);
    let deferred = deferCard([], 'run:a');
    deferred = deferCard(deferred, 'run:b');
    deferred = deferCard(deferred, 'run:a');

    expect(orderCards(cards, deferred, null).map((card) => card.key)).toEqual(['run:c', 'run:b', 'run:a']);
  });

  it('ignores deferred keys not present in cards', () => {
    const ordered = orderCards(cardsOf(['a', 'b']), ['run:gone', 'run:a'], null);

    expect(ordered.map((card) => card.key)).toEqual(['run:b', 'run:a']);
  });
});

describe('proposalContextOf', () => {
  it('formats a run take with a short title first, agent, route, files, and summary', () => {
    const [card] = deckOf([], {}, [
      {
        ...run('r1'),
        summary: 'Made the hero bigger\nAdded extra padding',
        files: [
          { path: 'src/Hero.svelte', kind: FileKind.Modified, diff: null },
          { path: 'src/hero.css', kind: FileKind.Added, diff: null }
        ]
      }
    ]);

    expect(proposalContextOf(card.takes[0])).toBe(
      [
        'Proposal: Made the hero bigger',
        'agent: OpenCode',
        'route: /',
        'files: src/Hero.svelte, src/hero.css',
        'summary: Made the hero bigger\nAdded extra padding'
      ].join('\n')
    );
  });

  it('truncates long first lines for the chip title', () => {
    const long = 'Refactored the entire navigation header layout to support nested dropdown menus';
    const [card] = deckOf([], {}, [{ ...run('r2'), summary: long }]);
    const first = proposalContextOf(card.takes[0]).split('\n')[0];

    expect(first).toBe('Proposal: Refactored the entire navigation header…');
  });
});

describe('withdrawMessage', () => {
  it('rejects the agent run when the edit targets a run', () => {
    expect(withdrawMessage({ id: 'r1', isRun: true })).toEqual({ kind: ToHost.AgentRunReject, id: 'r1' });
  });

  it('discards the proposal when the edit targets a proposal', () => {
    expect(withdrawMessage({ id: 'p1', isRun: false })).toEqual({ kind: ToHost.ProposalDiscard, id: 'p1' });
  });
});

describe('staleNoteOf', () => {
  const take = (shape: { routes: string[]; files: number; stale?: string[] }) => ({ proposal: {} as never, shape });

  it('says nothing about a proposal that still fits the page', () => {
    expect(staleNoteOf(take({ routes: ['/'], files: 1, added: 2, removed: 1 } as never))).toBeNull();
  });

  it('says the page changed since, without repeating the buttons next to it', () => {
    const note = staleNoteOf(take({ routes: ['/'], files: 1, stale: ['src/App.module.css'] }));

    expect(note).toContain('changed since');
    expect(note).toContain('src/App.module.css');
    expect(note).not.toMatch(/Another version|Tweak|Discard/);
  });
});
