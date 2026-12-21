import { describe, expect, it } from 'vitest';
import { notifyTools } from './notify-tools';

type Call = { path: string; body?: unknown };

function rig(reply: Record<string, unknown>, chat: string | null = 'chat-1') {
  const calls: Call[] = [];
  const tools = notifyTools(async (path, _project, body) => (calls.push({ path, body }), reply), chat ?? undefined);

  return { calls, tools };
}

describe('feega_telegram_send', () => {
  it('sends the text for the chat and returns the outcome', async () => {
    const { tools, calls } = rig({ outcome: 'sent', note: 'Sent.' });

    const out = await tools.feega_telegram_send.run({ text: 'done' });

    expect(calls).toEqual([{ path: '/notify/send', body: { chat: 'chat-1', text: 'done' } }]);
    expect(out).toEqual({ outcome: 'sent', note: 'Sent.' });
  });

  it('returns the not connected note instead of failing', async () => {
    const { tools } = rig({ outcome: 'not_connected', note: 'Telegram is not connected.' });

    expect(await tools.feega_telegram_send.run({ text: 'done' })).toEqual({ outcome: 'not_connected', note: 'Telegram is not connected.' });
  });

  it('fails with the note when the host refuses', async () => {
    const { tools } = rig({ outcome: 'refused', note: 'The user did not approve the message.' });

    await expect(tools.feega_telegram_send.run({ text: 'done' })).rejects.toThrow('did not approve');
  });

  it('works only inside a Feega agent chat', async () => {
    const { tools, calls } = rig({}, null);

    await expect(tools.feega_telegram_send.run({ text: 'x' })).rejects.toThrow('only inside a Feega agent chat');
    expect(calls).toEqual([]);
  });
});
