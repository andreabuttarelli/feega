import { describe, expect, it } from 'vitest';
import { worktreeRoutes } from './worktree-routes';

const asked = (reply: unknown, body: unknown) => {
  const calls: [string, string][] = [];
  const route = worktreeRoutes({ add: async (chat, project) => (calls.push([chat, project]), reply as { dir: string; branch: string }) })['/worktree'];

  return { calls, answer: route(new URLSearchParams(), body) };
};

describe('the worktree route', () => {
  it('opens the worktree of the project for the chat', async () => {
    const t = asked({ dir: '/w/r2', branch: 'feega/agent-r2' }, { chat: 'c1', project: 'app' });

    expect(await t.answer).toEqual({ dir: '/w/r2', branch: 'feega/agent-r2' });
    expect(t.calls).toEqual([['c1', 'app']]);
  });

  it('refuses a request without a chat and a project', async () => {
    const t = asked({}, { chat: 'c1' });

    expect(await t.answer).toEqual({ error: 'A worktree needs a chat and a project.' });
    expect(t.calls).toEqual([]);
  });
});
