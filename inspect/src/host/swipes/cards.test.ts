import { describe, expect, it } from 'vitest';
import { CardKind, orderDeck } from '../../../../packages/swipe-model/src';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { Outcome } from '../routines/outcome';
import type { RoutineRow } from '../routines/rows';
import { DesignSeverity, type DesignFinding } from '../design-audit/design-audit';
import { MessageState } from './outbox';
import { fromDesignFinding, fromOutgoing, fromFailedRoutine, fromFlowFinding, fromOffer, fromProposal, fromRun } from './cards';

const proposal = { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Bolder hero', variant: 'bold', signal: { kind: 'manual', fingerprint: 'bold' }, state: ProposalState.Ready, at: '2026-12-17T10:00:00.000Z' } as Proposal;
const run = { id: 'r1', chat: null, agent: 'Designer', branch: 'feega/pricing', prompt: 'Make the pricing page', status: RunStatus.Review, summary: 'Pricing page done', plan: [], files: [{ path: 'a.svelte' }, { path: 'b.svelte' }], conflicts: [], note: null, pr: null } as unknown as RunView;

describe('cards from the host', () => {
  it('a variant proposal is a page change that says what it touches', () => {
    const card = fromProposal(proposal, { routes: ['/', '/login'], files: 2 });

    expect(card).toMatchObject({ id: 'proposal:p1', kind: CardKind.PageChange, title: 'Bolder hero', agent: 'Designer' });
    expect(card.preview).toMatchObject({ routes: ['/', '/login'], files: 2 });
  });

  it('a data proposal is a content change', () => {
    const card = fromProposal({ ...proposal, data: { finding: 'no-view', view: 'team', files: [{ path: '.feega/views/team.json', content: '{}' }] } });

    expect(card.kind).toBe(CardKind.ContentChange);
  });

  it('a finished run waits as agent work with the files counted', () => {
    expect(fromRun(run, 1)).toMatchObject({ id: 'run:r1', kind: CardKind.AgentWork, preview: { files: 2, summary: 'Pricing page done' } });
  });

  it('a run in conflict or failed becomes a problem, one still working is no card', () => {
    expect(fromRun({ ...run, status: RunStatus.Conflict, conflicts: ['a.svelte'] }, 1)?.kind).toBe(CardKind.Problem);
    expect(fromRun({ ...run, status: RunStatus.Failed, note: 'Build broke' }, 1)?.kind).toBe(CardKind.Problem);
    expect(fromRun({ ...run, status: RunStatus.Conflict }, 1)?.id).toBe('run-problem:r1');
    expect(fromRun({ ...run, status: RunStatus.Working }, 1)).toBeNull();
  });

  it('an agent offer is an offer', () => {
    const card = fromOffer({ id: 'o1', agent: 'Designer', text: 'Shall I fix the 3 broken links?', askedAt: 5, findings: [{ key: 'k', text: 'Link /a is broken', route: '/a' }] } as never);

    expect(card).toMatchObject({ id: 'offer:o1', kind: CardKind.Offer, title: 'Shall I fix the 3 broken links?' });
  });

  it('a title with a path or a tool name is replaced by plain words', () => {
    expect(fromProposal({ ...proposal, line: 'Edited src/Hero.svelte' }).title).toBe('A change to your page');
  });

  it('flow findings of one kind group into one card on the deck', () => {
    const finding = (step: number) => ({ step, kind: 'no-feedback', message: 'No feedback after click', route: '/checkout' }) as never;
    const deck = orderDeck([fromFlowFinding('Checkout', finding(1), 1), fromFlowFinding('Checkout', finding(2), 2)]);

    expect(deck).toHaveLength(1);
    expect(deck[0].members).toHaveLength(2);
    expect(deck[0].kind).toBe(CardKind.Problem);
  });

  it('design findings of one rule group', () => {
    const f = (line: number) => ({ rule: 'contrast', name: 'Low contrast', description: 'x', severity: DesignSeverity.Error, category: 'Colour', file: 'a.svelte', line, selector: null, snippet: '' }) as DesignFinding;

    expect(orderDeck([fromDesignFinding(f(1), 'Designer', 1), fromDesignFinding(f(2), 'Designer', 2)])).toHaveLength(1);
  });

  it('a routine that failed is a problem, one that ran fine is no card', () => {
    const row = (outcome: Outcome) => ({ id: 'rt', name: 'Weekly check', agent: 'Designer', history: [{ at: '2026-12-20T10:00:00.000Z', outcome, proposals: [], note: 'Timed out' }] }) as unknown as RoutineRow;

    expect(fromFailedRoutine(row(Outcome.Failed))?.kind).toBe(CardKind.Problem);
    expect(fromFailedRoutine(row(Outcome.Nothing))).toBeNull();
  });

  it('a prepared message is an outside card that names the act and the app', () => {
    const message = { id: 'm1', app: 'gmail', title: 'Answer Maya about teams', to: 'maya@northwind.studio', subject: 'Re: teams', body: 'Hi', agent: 'Designer', at: 4, state: MessageState.Prepared } as never;

    expect(fromOutgoing(message)).toMatchObject({ id: 'outbox:m1', kind: CardKind.Outside, yesLabel: 'Send with Gmail', preview: { app: 'Gmail', to: 'maya@northwind.studio', body: 'Hi' } });
  });

  it('a message that is sending, sent or thrown away is no card', () => {
    const at = (state: MessageState) => ({ id: 'm1', app: 'gmail', to: 'a@b.co', subject: 's', body: 'b', agent: 'x', at: 4, state }) as never;

    expect([MessageState.Sending, MessageState.Sent, MessageState.Unknown, MessageState.Discarded].map((s) => fromOutgoing(at(s)))).toEqual([null, null, null, null]);
  });
});

it('carries the brief of a proposal onto its card, without the chat words', () => {
  const brief = { asks: 'Bolder hero?', onYes: 'The hero is saved.', consequences: 'Nothing goes online.', details: '# Why' };

  expect(fromProposal({ ...proposal, brief }).preview).toMatchObject({ brief });
  expect(fromProposal(proposal).preview).not.toHaveProperty('brief');
  expect(fromProposal({ ...proposal, chat: 'c1', sees: 'The title fits.' }).preview).not.toHaveProperty('sees');
});

it('marks run and question cards with the chat that made them', () => {
  expect(fromRun({ ...run, chat: 'c1' }, 1)?.chat).toBe('c1');
  expect(fromOffer({ id: 'o1', agent: 'Designer', text: 'Shall I fix it?', askedAt: 5, findings: [], chat: 'c2' } as never).chat).toBe('c2');
});
