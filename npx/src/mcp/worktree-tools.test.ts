import { describe, expect, it } from 'vitest';
import { worktreeTools } from './worktree-tools';

type Call = { path: string; body?: unknown };

function rig(reply: Record<string, unknown>, chat: string | null = 'chat-1') {
  const calls: Call[] = [];
  const tools = worktreeTools(async (path, _project, body) => (calls.push({ path, body }), reply), chat ?? undefined);

  return { calls, tools };
}

describe('feega_worktree', () => {
  it('asks the editor for a worktree of the project in this chat and returns where to edit', async () => {
    const { tools, calls } = rig({ dir: '/w/.feega-worktrees/r2', branch: 'feega/agent-r2' });

    const out = await tools.feega_worktree.run({ project: 'app' });

    expect(calls).toEqual([{ path: '/worktree', body: { chat: 'chat-1', project: 'app' } }]);
    expect(out).toEqual({ dir: '/w/.feega-worktrees/r2', branch: 'feega/agent-r2' });
  });

  it('turns the reason of a refusal into an error', async () => {
    const { tools } = rig({ error: 'No project nope in this workspace.' });

    await expect(tools.feega_worktree.run({ project: 'nope' })).rejects.toThrow('No project nope in this workspace.');
  });

  it('works only inside a Feega agent chat', async () => {
    const { tools, calls } = rig({}, null);

    await expect(tools.feega_worktree.run({ project: 'app' })).rejects.toThrow('only inside a Feega agent chat');
    expect(calls).toEqual([]);
  });
});
