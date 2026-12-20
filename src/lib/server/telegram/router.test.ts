import { describe, expect, it } from 'vitest';
import { callbackData, Intent, keyOf, routeUpdate, type Update } from './router';

const text = (body: string): Update => ({ update_id: 1, message: { chat: { id: 5 }, from: { id: 9 }, text: body } });
const press = (data: string): Update => ({ update_id: 2, callback_query: { id: 'cb', from: { id: 9 }, data, message: { message_id: 7, chat: { id: 5 } } } });

describe('routeUpdate', () => {
  it.each([
    ['/projects', Intent.Projects],
    ['/agents', Intent.Agents],
    ['/disconnect', Intent.Disconnect],
    ['/help', Intent.Help],
    ['/projects@feega_bot', Intent.Projects],
    ['/nonsense', Intent.Help]
  ])('routes %s', (body, intent) => {
    expect(routeUpdate(text(body))?.intent).toBe(intent);
  });

  it('carries the start token', () => {
    expect(routeUpdate(text('/start abc_123'))).toMatchObject({ intent: Intent.Start, arg: 'abc_123', chat: 5, user: 9 });
  });

  it('sends plain text to the agent', () => {
    expect(routeUpdate(text('make the hero bigger'))).toMatchObject({ intent: Intent.Say, arg: 'make the hero bigger' });
  });

  it('ignores updates it cannot act on', () => {
    expect(routeUpdate({ update_id: 3 })).toBeNull();
    expect(routeUpdate(press('zz:1'))).toBeNull();
  });
});

describe('proposal buttons', () => {
  it('apply and skip carry the proposal key and the message to edit', () => {
    const id = 'prop-2026-12-20-long-identifier-from-the-host';

    expect(routeUpdate(press(callbackData(Intent.Apply, id)))).toMatchObject({ intent: Intent.Apply, arg: keyOf(id), callbackId: 'cb', messageId: 7 });
    expect(routeUpdate(press(callbackData(Intent.Skip, id)))).toMatchObject({ intent: Intent.Skip, arg: keyOf(id) });
  });

  it('keeps every button inside the 64 bytes Telegram allows', () => {
    const long = 'x'.repeat(500);

    expect(Buffer.byteLength(callbackData(Intent.Apply, long))).toBeLessThanOrEqual(64);
    expect(Buffer.byteLength(callbackData(Intent.PickProject, long))).toBeLessThanOrEqual(64);
  });

  it('gives different ids different keys', () => {
    expect(keyOf('one')).not.toBe(keyOf('two'));
  });
});
