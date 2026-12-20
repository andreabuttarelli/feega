import { describe, expect, it, vi } from 'vitest';
import { handleWebhook, SECRET_HEADER } from './webhook';

const SECRET = 'hook-secret';
const UPDATE = { update_id: 1, message: { chat: { id: 5 }, from: { id: 9 }, text: 'hi' } };

const post = (headers: Record<string, string>, body: unknown = UPDATE) => new Request('https://x.test/api/v1/telegram/webhook', { method: 'POST', headers, body: JSON.stringify(body) });

describe('handleWebhook', () => {
  it('refuses a request without the secret header', async () => {
    const handle = vi.fn();

    const response = await handleWebhook(post({}), { secret: SECRET, handle });

    expect(response.status).toBe(401);
    expect(handle).not.toHaveBeenCalled();
  });

  it('refuses a wrong secret', async () => {
    const handle = vi.fn();

    const response = await handleWebhook(post({ [SECRET_HEADER]: 'nope' }), { secret: SECRET, handle });

    expect(response.status).toBe(401);
    expect(handle).not.toHaveBeenCalled();
  });

  it('refuses everything while no secret is configured', async () => {
    const handle = vi.fn();

    const response = await handleWebhook(post({ [SECRET_HEADER]: '' }), { secret: undefined, handle });

    expect(response.status).toBe(401);
    expect(handle).not.toHaveBeenCalled();
  });

  it('hands the update to the bot when the secret matches', async () => {
    const handle = vi.fn().mockResolvedValue(undefined);

    const response = await handleWebhook(post({ [SECRET_HEADER]: SECRET }), { secret: SECRET, handle });

    expect(response.status).toBe(200);
    expect(handle).toHaveBeenCalledWith(UPDATE);
  });

  it('answers 200 to a malformed body so Telegram stops retrying', async () => {
    const handle = vi.fn();

    const response = await handleWebhook(post({ [SECRET_HEADER]: SECRET }, { nope: true }), { secret: SECRET, handle });

    expect(response.status).toBe(200);
    expect(handle).not.toHaveBeenCalled();
  });
});
