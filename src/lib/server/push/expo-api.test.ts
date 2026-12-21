import { describe, expect, it } from 'vitest';
import { expoApi, EXPO_BATCH, type Fetch } from './expo-api';
import type { ExpoMessage } from './push-owner';

const message = (to: string): ExpoMessage => ({ to, title: 'Claude', body: 'Finished', channelId: 'finished', data: { v: 1, kind: 'finished' as never, link: 'feega-mobile://', count: 1 }, sound: 'default', priority: 'high' });

type Call = { url: string; body: unknown; headers: Record<string, string> };

const fake = (answers: (Response | Error)[]) => {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const fetcher: Fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)), headers: init?.headers as Record<string, string> });
    const answer = answers.shift()!;
    if (answer instanceof Error) {
      throw answer;
    }
    return answer;
  };
  const api = expoApi({ fetcher, sleep: async (ms) => void sleeps.push(ms), base: 'https://expo.test/push', accessToken: 'tok' });

  return { api, calls, sleeps };
};

const ok = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });

describe('expoApi.send', () => {
  it('posts the messages to the fake endpoint with the access token and reads the tickets', async () => {
    const { api, calls } = fake([ok([{ status: 'ok', id: 'a' }, { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } }, { status: 'error', message: 'y', details: { error: 'MessageRateExceeded' } }])]);

    const tickets = await api.send([message('t1'), message('t2'), message('t3')]);

    expect(calls[0]).toMatchObject({ url: 'https://expo.test/push/send', headers: { authorization: 'Bearer tok' } });
    expect(tickets).toEqual([{ id: 'a', gone: false }, { id: null, gone: true }, { id: null, gone: false }]);
  });

  it('splits a long list in batches', async () => {
    const list = Array.from({ length: EXPO_BATCH + 1 }, (_, index) => message(`t${index}`));
    const { api, calls } = fake([ok(list.slice(0, EXPO_BATCH).map(() => ({ status: 'ok', id: 'x' }))), ok([{ status: 'ok', id: 'y' }])]);

    expect(await api.send(list)).toHaveLength(EXPO_BATCH + 1);
    expect(calls).toHaveLength(2);
  });

  it('retries a 429 and a 5xx with growing waits, then succeeds', async () => {
    const { api, sleeps, calls } = fake([new Response('slow', { status: 429 }), new Response('down', { status: 503 }), ok([{ status: 'ok', id: 'a' }])]);

    expect(await api.send([message('t1')])).toEqual([{ id: 'a', gone: false }]);
    expect(calls).toHaveLength(3);
    expect(sleeps).toEqual([1000, 2000]);
  });

  it('retries a network error and gives up after the last attempt without throwing', async () => {
    const { api, calls } = fake([new Error('boom'), new Error('boom'), new Error('boom'), new Error('boom')]);

    expect(await api.send([message('t1')])).toEqual([{ id: null, gone: false }]);
    expect(calls).toHaveLength(4);
  });

  it('does not retry a 4xx', async () => {
    const { api, calls } = fake([new Response('bad', { status: 400 })]);

    expect(await api.send([message('t1')])).toEqual([{ id: null, gone: false }]);
    expect(calls).toHaveLength(1);
  });
});

describe('expoApi.receipts', () => {
  it('maps receipts to gone devices', async () => {
    const { api, calls } = fake([ok({ a: { status: 'ok' }, b: { status: 'error', details: { error: 'DeviceNotRegistered' } }, c: { status: 'error', details: { error: 'MessageTooBig' } } })]);

    expect(await api.receipts(['a', 'b', 'c', 'd'])).toEqual({ a: { gone: false }, b: { gone: true }, c: { gone: false } });
    expect(calls[0]).toMatchObject({ url: 'https://expo.test/push/getReceipts', body: { ids: ['a', 'b', 'c', 'd'] } });
  });

  it('returns nothing when Expo cannot be reached', async () => {
    const { api } = fake([new Response('down', { status: 500 }), new Response('down', { status: 500 }), new Response('down', { status: 500 }), new Response('down', { status: 500 })]);

    expect(await api.receipts(['a'])).toEqual({});
  });
});
