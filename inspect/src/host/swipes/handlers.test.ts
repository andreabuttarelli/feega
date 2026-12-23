import { describe, expect, it, vi } from 'vitest';
import { CardKind, Decision, type SwipeCard } from '../../../../packages/swipe-model/src';
import { HeardKind } from '../ask-first/ask-first';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import { Source } from './cards';
import { offerHandler, problemHandler, runHandler } from './handlers';

const view = (over: Partial<RunView> = {}) => ({ id: 'r1', status: RunStatus.Review, note: null, conflicts: [], ...over }) as RunView;

describe('the run handler', () => {
  it('a yes approves the run and says ok when it landed', async () => {
    const runs = { view: vi.fn(() => undefined), approve: vi.fn(async () => undefined), reject: vi.fn(async () => undefined) };

    expect(await runHandler(runs).yes('r1')).toEqual({ ok: true });
    expect(runs.approve).toHaveBeenCalledWith('r1');
  });

  it('a yes that leaves the run waiting for review says it was not applied', async () => {
    const runs = { view: () => view({ status: RunStatus.Review }), approve: async () => undefined, reject: async () => undefined };

    expect((await runHandler(runs).yes('r1')).ok).toBe(false);
  });

  it('a no that leaves the run in place says it could not be dismissed', async () => {
    const runs = { view: () => view({ status: RunStatus.Applying }), approve: async () => undefined, reject: async () => undefined };

    expect((await runHandler(runs).no('r1')).ok).toBe(false);
  });

  it('a yes that ends in a conflict says so', async () => {
    const runs = { view: () => view({ status: RunStatus.Conflict, conflicts: ['Hero.svelte'] }), approve: async () => undefined, reject: async () => undefined };

    const out = await runHandler(runs).yes('r1');

    expect(out.ok === false && out.reason).toContain('Hero.svelte');
  });

  it('a yes that ends in a failure gives its note', async () => {
    const runs = { view: () => view({ status: RunStatus.Failed, note: 'Build broke' }), approve: async () => undefined, reject: async () => undefined };

    expect(await runHandler(runs).yes('r1')).toEqual({ ok: false, reason: 'Build broke' });
  });

  it('a no rejects the run and nothing can bring it back', async () => {
    const runs = { view: () => undefined, approve: async () => undefined, reject: vi.fn(async () => undefined) };
    const handler = runHandler(runs);

    expect(await handler.no('r1')).toEqual({ ok: true });
    expect(runs.reject).toHaveBeenCalledWith('r1');
    expect((await handler.undo('r1', Decision.No)).ok).toBe(false);
  });
});

describe('the offer handler', () => {
  const pending = [{ id: 'o1', agent: 'Designer' }];

  it('a yes answers the agent and starts what it offered', async () => {
    const heard = vi.fn(async () => ({ kind: HeardKind.Settled, ack: 'On it', done: Promise.resolve() }) as never);

    expect(await offerHandler({ pending: async () => pending as never, heard }).yes('o1')).toEqual({ ok: true });
    expect(heard).toHaveBeenCalledWith('Designer', 'yes');
  });

  it('says the question is closed when the agent no longer waits for an answer', async () => {
    const heard = vi.fn(async () => ({ kind: HeardKind.Pass }) as never);

    const out = await offerHandler({ pending: async () => pending as never, heard }).yes('o1');

    expect(out.ok).toBe(false);
  });

  it('a no tells the agent no', async () => {
    const heard = vi.fn(async () => ({ kind: HeardKind.Settled, ack: 'ok', done: Promise.resolve() }) as never);

    await offerHandler({ pending: async () => pending as never, heard }).no('o1');

    expect(heard).toHaveBeenCalledWith('Designer', 'no');
  });

  it('fails for an offer that is gone', async () => {
    expect((await offerHandler({ pending: async () => [], heard: vi.fn() }).yes('zzz')).ok).toBe(false);
  });
});

describe('the problem handler', () => {
  const card = { id: 'flow:x', kind: CardKind.Problem, agent: 'Checkout', title: 'No feedback after click', why: 'w', at: 1, groupKey: 'k', yesLabel: 'Ask', preview: { kind: CardKind.Problem, screen: '/checkout', broke: 'No feedback after click', fix: 'Show a loading state' } } as SwipeCard;

  it('a yes asks the agent to fix it with what broke and the idea, then clears the card', async () => {
    const task = vi.fn(async () => undefined);
    const dismiss = vi.fn(async () => undefined);

    const out = await problemHandler({ cardOf: () => card, task, dismiss, restore: vi.fn() }, Source.Flow).yes('x');

    expect(out).toEqual({ ok: true });
    expect(task).toHaveBeenCalledWith('Checkout', expect.stringContaining('Show a loading state'));
    expect(dismiss).toHaveBeenCalledWith(['flow:x']);
  });

  it('a no clears the card without asking anyone, and undo brings it back', async () => {
    const task = vi.fn();
    const dismiss = vi.fn(async () => undefined);
    const restore = vi.fn(async () => undefined);
    const handler = problemHandler({ cardOf: () => card, task, dismiss, restore }, Source.Flow);

    await handler.no('x');
    await handler.undo('x', Decision.No);

    expect(task).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith(['flow:x']);
    expect(restore).toHaveBeenCalledWith(['flow:x']);
  });

  it('a yes fails when the card is no longer there', async () => {
    expect((await problemHandler({ cardOf: () => undefined, task: vi.fn(), dismiss: vi.fn(), restore: vi.fn() }, Source.Flow).yes('x')).ok).toBe(false);
  });
});
