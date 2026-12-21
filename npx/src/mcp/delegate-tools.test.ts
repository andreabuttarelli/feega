import { describe, expect, it } from 'vitest';
import { delegateTools, DELEGATE_INSTRUCTIONS } from './delegate-tools';

type Call = { path: string; body?: unknown };

function rig(reply: Record<string, unknown>, chat: string | null = 'chat-1') {
  const calls: Call[] = [];
  const tools = delegateTools(async (path, _project, body) => (calls.push({ path, body }), reply), chat ?? undefined);

  return { calls, tools };
}

describe('feega_delegate', () => {
  it('asks the editor to start a background run and returns at once with its id', async () => {
    const { tools, calls } = rig({ ok: true, chat: 'chat-2' });

    const out = await tools.feega_delegate.run({ task: 'audit the footer', title: 'Footer', isolation: 'project' });

    expect(calls).toEqual([{ path: '/delegate', body: { chat: 'chat-1', task: 'audit the footer', title: 'Footer', isolation: 'project' } }]);
    expect(out).toMatchObject({ id: 'chat-2', note: expect.stringContaining('arrives in this chat') });
  });

  it('turns the reason of a refusal into an error', async () => {
    const { tools } = rig({ ok: false, error: 'A delegated run cannot delegate again.' });

    await expect(tools.feega_delegate.run({ task: 'x' })).rejects.toThrow('cannot delegate again');
  });

  it('works only inside a Feega agent chat', async () => {
    const { tools, calls } = rig({}, null);

    await expect(tools.feega_delegate.run({ task: 'x' })).rejects.toThrow('only inside a Feega agent chat');
    expect(calls).toEqual([]);
  });

  it('tells agents to prefer it for long work, and to background their own subagents', () => {
    expect(DELEGATE_INSTRUCTIONS).toContain('feega_delegate');
    expect(DELEGATE_INSTRUCTIONS).toContain('run_in_background');
    expect(DELEGATE_INSTRUCTIONS.split('\n').length).toBeLessThanOrEqual(2);
  });
});
