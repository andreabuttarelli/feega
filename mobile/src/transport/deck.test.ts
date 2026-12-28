import { describe, expect, it } from 'vitest';
import { cardOfProposal, cardOfRun, messagesFor, reviewableRuns } from './deck';
import { CardKind, ProposalState, Verdict, type Proposal } from './types';

const row = { id: 'p1', agent: 'Designer', project: 'site', route: '/pricing', line: 'Bolder hero', variant: 'v1', signal: { kind: 'manual', fingerprint: 'v1' }, state: 'ready', at: 'now' };

const run = (over: Record<string, unknown> = {}) => ({ id: 'r1', chat: 'c9', agent: 'Developer', branch: 'feega/r1', prompt: 'Add a dark mode toggle', status: 'review', summary: 'Adds a dark mode toggle to the header.', plan: [], files: [{ path: 'src/Header.tsx', kind: 'modified', diff: { path: 'src/Header.tsx', added: 12, removed: 3, hunks: [] } }, { path: 'src/theme.css', kind: 'added', diff: null }], conflicts: [], note: null, pr: { number: 42, url: 'https://x/pull/42' }, ...over });

describe('a card from a proposal row', () => {
  it('carries the line, route, agent and the shape the host measured', () => {
    const card = cardOfProposal(row, { routes: ['/pricing'], files: 3, added: 14, removed: 2 });

    expect(card).toMatchObject({ id: 'p1', kind: CardKind.Proposal, title: 'Bolder hero', route: '/pricing', agent: 'Designer', files: 3, added: 14, removed: 2, project: 'site', state: ProposalState.Ready, chat: null, pr: null });
  });

  it('says nothing about lines when the host did not count them', () => {
    expect(cardOfProposal(row, undefined)).toMatchObject({ files: 0, added: null, removed: null });
  });
});

describe('a card whose page changed since', () => {
  it('replaces the pictures with a note that names the choices', () => {
    const card = cardOfProposal(row, { routes: ['/pricing'], files: 1, stale: ['src/App.module.css'] });

    expect(card.note).toContain('src/App.module.css changed since');
    expect(card.note).toMatch(/Another version.*Tweak.*Discard/);
  });

  it('has no note while the proposal still fits the page', () => {
    expect(cardOfProposal(row, { routes: ['/'], files: 1, added: 1, removed: 1 }).note).toBeNull();
  });
});

describe('a card from a finished agent run', () => {
  it('shows the summary, the files, the pull request and the lines of the run', () => {
    const card = cardOfRun(run());

    expect(card).toMatchObject({ id: 'r1', kind: CardKind.Run, chat: 'c9', agent: 'Developer', title: 'Add a dark mode toggle', note: 'Adds a dark mode toggle to the header.', paths: ['src/Header.tsx', 'src/theme.css'], files: 2, added: 12, removed: 3, pr: 42 });
  });

  it('titles the card with the task, even when the run has no summary', () => {
    expect(cardOfRun(run({ summary: '' })).title).toBe('Add a dark mode toggle');
  });

  it('lists only the runs waiting for review', () => {
    const all = [run(), run({ id: 'r2', status: 'working' }), run({ id: 'r3', status: 'conflict' }), run({ id: 'r4', status: 'failed' })];

    expect(reviewableRuns(all).map((each) => each.id)).toEqual(['r1', 'r3']);
  });
});

const card = (over: Partial<Proposal> = {}): Proposal => ({ ...cardOfProposal(row, undefined), ...over });

describe('what the phone sends for each way to decide', () => {
  it('accepts a proposal and approves a run', () => {
    expect(messagesFor(card(), Verdict.Accept)).toEqual([{ kind: 'proposal-accept', id: 'p1' }]);
    expect(messagesFor(cardOfRun(run()), Verdict.Accept)).toEqual([{ kind: 'agent-run-approve', id: 'r1' }]);
  });

  it('discards a proposal and rejects a run', () => {
    expect(messagesFor(card(), Verdict.Discard)).toEqual([{ kind: 'proposal-discard', id: 'p1' }]);
    expect(messagesFor(cardOfRun(run()), Verdict.Discard)).toEqual([{ kind: 'agent-run-reject', id: 'r1' }]);
  });

  it('saves a never-suggest rule and declines for both proposals and runs', () => {
    expect(messagesFor(card(), Verdict.Never)).toEqual([{ kind: 'never-again-add', text: 'Bolder hero', where: 'phone' }, { kind: 'proposal-discard', id: 'p1' }]);
    expect(messagesFor(cardOfRun(run()), Verdict.Never, 'Dark mode toggle')).toEqual([{ kind: 'never-again-add', text: 'Dark mode toggle', where: 'phone' }, { kind: 'agent-run-reject', id: 'r1' }]);
  });

  it('asks for another version with a plain message to the run chat', () => {
    expect(messagesFor(cardOfRun(run()), Verdict.Another)).toEqual([{ kind: 'ai-send', text: 'Make another version of "Add a dark mode toggle".', context: null, images: [], chat: 'c9' }]);
  });

  it('asks for another version of a proposal without naming a chat', () => {
    expect(messagesFor(card(), Verdict.Another)).toEqual([{ kind: 'ai-send', text: 'Make another version of "Bolder hero" on /pricing.', context: null, images: [] }]);
  });

  it('tweaks a run by telling its chat what to change, with the run as context', () => {
    const [sent, ...rest] = messagesFor(cardOfRun(run()), Verdict.Tweak, 'Put it in the footer');

    expect(rest).toEqual([]);
    expect(sent).toMatchObject({ kind: 'ai-send', text: 'Put it in the footer', chat: 'c9' });
    expect(sent.context).toContain('Proposal: Adds a dark mode toggle to the header.');
    expect(sent.context).toContain('files: src/Header.tsx, src/theme.css');
  });

  it('tweaks a proposal and withdraws it, as the desktop does', () => {
    const sent = messagesFor(card(), Verdict.Tweak, 'Less bold');

    expect(sent.map((each) => each.kind)).toEqual(['ai-send', 'proposal-discard']);
    expect(sent[0]).toMatchObject({ text: 'Less bold' });
    expect(sent[0].context).toContain('route: /pricing');
  });

  it('sends nothing for a tweak without a message', () => {
    expect(messagesFor(card(), Verdict.Tweak, '   ')).toEqual([]);
    expect(messagesFor(card(), Verdict.Tweak)).toEqual([]);
  });
});
