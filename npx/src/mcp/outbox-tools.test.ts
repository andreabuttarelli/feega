import { describe, expect, it } from 'vitest';
import { outboxTools } from './outbox-tools';

function rig(reply: Record<string, unknown>, chat: string | null = 'chat-1') {
  const calls: { path: string; body?: unknown }[] = [];
  const tools = outboxTools(async (path, _project, body) => (calls.push({ path, body }), reply), chat ?? undefined);

  return { calls, tools };
}

const message = { title: 'Answer Maya about teams', to: 'maya@northwind.studio', subject: 'Re: teams', body: 'Yes, it works for six.' };

describe('feega_outbox_prepare', () => {
  it('prepares the message for the chat and returns the host answer', async () => {
    const { tools, calls } = rig({ outcome: 'prepared', note: 'Ready for you to approve.' });

    const out = await tools.feega_outbox_prepare.run(message);

    expect(calls).toEqual([{ path: '/outbox/prepare', body: { chat: 'chat-1', app: 'gmail', ...message } }]);
    expect(out).toEqual({ outcome: 'prepared', note: 'Ready for you to approve.' });
  });

  it('fails with the host note when the message is refused', async () => {
    const { tools } = rig({ outcome: 'refused', note: 'Use plain words a person would say.' });

    await expect(tools.feega_outbox_prepare.run(message)).rejects.toThrow('plain words');
  });

  it('works only inside a Feega agent chat', async () => {
    const { tools, calls } = rig({}, null);

    await expect(tools.feega_outbox_prepare.run(message)).rejects.toThrow('only inside a Feega agent chat');
    expect(calls).toEqual([]);
  });

  it('has no tool that sends', () => {
    expect(Object.keys(rig({}).tools)).toEqual(['feega_outbox_prepare']);
  });
});
