import { describe, expect, it, vi } from 'vitest';
import { PhoneOutcome, PushKind } from '../../../packages/share-protocol/src/push';
import { cloudApi } from './cloud-api';

const EVENTS = [{ kind: PushKind.Answer, agent: 'Designer', chat: 'c1' }];

const api = (token: string | null, send: typeof fetch) => cloudApi({ base: 'https://oh.test', token: async () => token, fetch: send });

describe('cloudApi.pushPhone', () => {
  it('posts the events with the signed-in token to the caller push route', async () => {
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ outcome: 'sent', devices: 1 }), { status: 200 }));

    expect(await api('jwt', send).pushPhone(EVENTS)).toBe(PhoneOutcome.Sent);

    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://oh.test/api/v1/me/push');
    expect(init.headers.authorization).toBe('Bearer jwt');
    expect(JSON.parse(init.body)).toEqual({ events: EVENTS });
  });

  it('sends nothing when signed out', async () => {
    const send = vi.fn();

    expect(await api(null, send).pushPhone(EVENTS)).toBe(PhoneOutcome.Muted);
    expect(send).not.toHaveBeenCalled();
  });

  it('reports unavailable when the server cannot push yet', async () => {
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'push_unavailable' }), { status: 503 }));

    expect(await api('jwt', send).pushPhone(EVENTS)).toBe(PhoneOutcome.Unavailable);
  });
});
