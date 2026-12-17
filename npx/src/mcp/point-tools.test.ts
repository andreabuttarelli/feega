import { afterEach, describe, expect, it } from 'vitest';
import type { AgentPoint } from '../../../inspect/src/agents/agent-point';
import { startBridge, type Bridge } from '../../../inspect/src/host/local-bridge/server';
import { pointTools } from './point-tools';

let open: Bridge | null = null;

afterEach(async () => {
  await open?.close();
  open = null;
});

async function rig(chat?: string) {
  const shown: AgentPoint[] = [];
  open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, point: { agentOf: async () => 'Designer', show: (point) => void shown.push(point) } });
  const { port, token } = open;
  const show = async (query: string) => (await (await fetch(`http://127.0.0.1:${port}/point?${query}`, { headers: { authorization: `Bearer ${token}` } })).json()) as Record<string, unknown>;

  return { shown, tool: pointTools(show, chat).feega_point };
}

describe('feega_point', () => {
  it('shows the cursor of the agent a stub model names', async () => {
    const { shown, tool } = await rig();

    await tool.run({ agent: 'Developer', route: '/pricing', selector: 'h1', label: 'fixing the title' });

    expect(shown).toEqual([{ agent: 'Developer', route: '/pricing', selector: 'h1', label: 'fixing the title' }]);
  });

  it('takes the agent from the chat when the call names none', async () => {
    const { shown, tool } = await rig('chat-1');

    await tool.run({ route: '/' });

    expect(shown[0]).toMatchObject({ agent: 'Designer', route: '/' });
  });

  it('fails when nobody owns the cursor', async () => {
    const { tool } = await rig();

    await expect(tool.run({ route: '/' })).rejects.toThrow('Say which agent');
  });
});
