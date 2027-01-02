import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CardKind, Decision } from '../../../../packages/swipe-model/src';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { MessageState } from './outbox';
import { NoteState, noteStore } from './notes';
import { swipesSession, type SwipesDeps } from './session';

const proposal = { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Bolder hero', variant: 'bold', signal: { kind: 'manual', fingerprint: 'bold' }, state: ProposalState.Ready, at: '2026-12-17T10:00:00.000Z' } as Proposal;
const failedRun = { id: 'r1', chat: null, agent: 'Designer', branch: 'b', prompt: 'Pricing page', status: RunStatus.Failed, summary: '', plan: [], files: [], conflicts: [], note: 'Build broke', pr: null } as unknown as RunView;

function rig(over: Partial<SwipesDeps> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'swipes-session-'));
  const notes = noteStore({ root: () => root, now: () => 5, newId: () => 'n1' });
  const deps: SwipesDeps = {
    root: () => root,
    now: () => 5,
    proposals: { ready: async () => [proposal], shapes: async () => ({}), accept: vi.fn(async () => ({ ok: true as const })), discard: vi.fn(async () => ({ ok: true as const })), undo: vi.fn(async () => ({ ok: true as const })) },
    runs: { list: () => [failedRun], approve: vi.fn(async () => undefined), reject: vi.fn(async () => undefined) },
    offers: { pending: async () => [], heard: vi.fn() },
    routines: async () => [],
    flowFindings: async () => [],
    outgoing: { list: async () => [{ id: 'm1', app: 'gmail', title: 'Answer Maya about teams', to: 'maya@northwind.studio', subject: 's', body: 'b', agent: 'Designer', at: 1, state: MessageState.Prepared }], send: vi.fn(async () => ({ ok: true as const })), discard: vi.fn(async () => undefined), restore: vi.fn(async () => undefined) } as never,
    task: vi.fn(async () => undefined),
    openChat: vi.fn(),
    notes,
    say: vi.fn(async () => ({ ok: true as const })),
    ...over
  };

  return { deps, notes, session: swipesSession(deps) };
}

describe('the swipes session', () => {
  it('builds the deck: broken run first, then the waiting message, then the idea', async () => {
    const { session } = rig();

    expect((await session.deck()).map((card) => card.kind)).toEqual([CardKind.Problem, CardKind.Outside, CardKind.PageChange]);
  });

  it('a no on a problem clears it from the next deck, and undo brings it back', async () => {
    const { session } = rig();
    const card = (await session.deck())[0];

    await session.run(card, Decision.No);
    expect((await session.deck()).map((c) => c.id)).not.toContain(card.id);
    await session.revert(card, Decision.No);

    expect((await session.deck()).map((c) => c.id)).toContain(card.id);
  });

  it('a yes on a problem asks its agent to fix it', async () => {
    const { session, deps } = rig();
    const card = (await session.deck())[0];

    await session.run(card, Decision.Yes);

    expect(deps.task).toHaveBeenCalledWith('Designer', expect.stringContaining('Build broke'));
  });

  it('a yes on the message sends it through the outbox only then', async () => {
    const { session, deps } = rig();
    const card = (await session.deck()).find((c) => c.kind === CardKind.Outside)!;

    expect(deps.outgoing.send).not.toHaveBeenCalled();
    await session.run(card, Decision.Yes);

    expect(deps.outgoing.send).toHaveBeenCalledWith('m1');
  });

  it('a finding recorded on a flow becomes a problem card, and equal ones group', async () => {
    const finding = (step: number) => ({ flow: 'checkout', finding: { step, kind: 'broken-link', message: 'Pay button leads nowhere' } });
    const { session } = rig({ flowFindings: async () => [finding(1), finding(2)] as never });

    const cards = (await session.deck()).filter((card) => card.kind === CardKind.Problem && card.agent === 'checkout');

    expect(cards).toHaveLength(1);
    expect(cards[0].members).toHaveLength(2);
  });

  it('a hushed agent gives no card', async () => {
    const { session } = rig();

    await session.hush({ agent: 'Designer' });

    expect(await session.deck()).toEqual([]);
  });

  const NOTE = { agent: 'Designer', chat: 'c1', title: 'Pick a headline', body: 'Two options are ready.', answers: ['Use the first', 'Use the second'] };

  it('sends one answer to the chat that asked, however often it is pressed', async () => {
    const { deps, notes, session } = rig();
    await notes.post(NOTE);
    const card = (await session.deck()).find((one) => one.title === NOTE.title)!;

    const outs = await Promise.all([session.reply(card, 'Use the second'), session.reply(card, 'Use the second')]);

    expect(outs.filter((out) => out.ok)).toHaveLength(1);
    expect(vi.mocked(deps.say).mock.calls).toEqual([['c1', 'Pick a headline\n\nUse the second']]);
    expect((await session.deck()).map((one) => one.title)).not.toContain(NOTE.title);
  });

  it('keeps the message in the inbox when the answer does not reach the chat', async () => {
    const { deps, notes, session } = rig({ say: async () => ({ ok: false, reason: 'The chat is closed' }) });
    await notes.post(NOTE);
    const card = (await session.deck()).find((one) => one.title === NOTE.title)!;

    expect(await session.reply(card, 'Use the first')).toEqual({ ok: false, reason: 'The chat is closed' });
    expect((await session.deck()).map((one) => one.title)).toContain(NOTE.title);
  });
});
