import { describe, expect, it } from 'vitest';
import { Isolation } from '../ai/delegate-text';
import type { Delegation } from '../ai/ai-chat';
import { delegateRoutes } from './delegate-routes';

const asked = (body: unknown) => {
  const calls: Delegation[] = [];
  const route = delegateRoutes({ start: async (ask) => (calls.push(ask), { ok: true, chat: 'c2' }) })['/delegate'];

  return { calls, answer: route(new URLSearchParams(), body) };
};

describe('the delegate route', () => {
  it('starts the run for the chat and answers with its id', async () => {
    const t = asked({ chat: 'c1', task: 'audit the footer', title: 'Footer', isolation: Isolation.Project });

    expect(await t.answer).toEqual({ ok: true, chat: 'c2' });
    expect(t.calls).toEqual([{ from: 'c1', task: 'audit the footer', title: 'Footer', isolation: Isolation.Project }]);
  });

  it('works in a worktree unless told otherwise', async () => {
    const t = asked({ chat: 'c1', task: 'audit the footer' });

    await t.answer;

    expect(t.calls[0].isolation).toBe(Isolation.Worktree);
  });

  it('refuses a request without a chat and a task', async () => {
    const t = asked({ chat: 'c1', task: '  ' });

    expect(await t.answer).toEqual({ ok: false, error: 'A delegation needs a chat and a task.' });
    expect(t.calls).toEqual([]);
  });
});
