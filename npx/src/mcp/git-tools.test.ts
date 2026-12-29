import { describe, expect, it } from 'vitest';
import { gitTools } from './git-tools';

type Asked = { path: string; project: string | undefined; body: unknown };

function rig(chat?: string) {
  const asked: Asked[] = [];
  const ask = async (path: string, project?: string, body?: unknown) => (asked.push({ path, project, body }), { outcome: 'done', text: 'ok' });

  return { asked, tools: gitTools(ask, chat) };
}

describe('git tools', () => {
  it('names the chat that switches branch or checks out a commit', async () => {
    const { tools, asked } = rig('chat-1');

    await tools.feega_git_switch.run({ name: 'main' });
    await tools.feega_git_checkout_commit.run({ sha: 'abc1234' });

    expect(asked).toEqual([
      { path: '/git/switch', project: undefined, body: { name: 'main', chat: 'chat-1' } },
      { path: '/git/checkout', project: undefined, body: { sha: 'abc1234', chat: 'chat-1' } }
    ]);
  });

  it('sends the same request outside a chat', async () => {
    const { tools, asked } = rig();

    await tools.feega_git_switch.run({ name: 'main' });

    expect(asked).toEqual([{ path: '/git/switch', project: undefined, body: { name: 'main' } }]);
  });
});
