import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { hostKeyPair } from '../../../packages/share-protocol/src/host-proof';
import { hostApi, Reply, type HostApi } from './api';
import { keepLinked, LinkEnd, type KeepLinked, type Opening } from './link';

describe('closing the link', () => {
  it('drops the connection the moment it is aborted, not at the next heartbeat', async () => {
    const abort = new AbortController();
    const close = vi.fn();
    const api = { token: async () => ({ reply: Reply.Token, token: 't', origin: 'https://x.test' }) } as unknown as HostApi;
    let linked: () => void = () => undefined;
    const connected = new Promise<void>((resolve) => (linked = resolve));

    void keepLinked({ id: 'abcdefghij', privateKey: (await hostKeyPair()).privateKey, version: '0', platform: 'darwin', heartbeatMs: 1, signal: abort.signal, api, say: () => undefined, now: Date.now, sleep: () => new Promise<void>(() => undefined), connect: () => (linked(), { close }) });
    await connected;

    abort.abort();

    expect(close).toHaveBeenCalledOnce();
  });
});

describe('a connection the relay turns away', () => {
  const api = { token: async () => ({ reply: Reply.Token, token: 't', origin: 'https://x.test' }) } as unknown as HostApi;

  async function linked(status: number) {
    const said: string[] = [];
    const abort = new AbortController();
    const end = keepLinked({ id: 'abcdefghij', privateKey: (await hostKeyPair()).privateKey, version: '0', platform: 'darwin', heartbeatMs: 1, signal: abort.signal, api, say: (line) => void said.push(line), now: Date.now, sleep: () => new Promise<void>(() => undefined), connect: ({ onEnded }) => (queueMicrotask(() => onEnded(status)), { close: () => undefined }) });

    return { end, said, abort };
  }

  it('ends at once when the address was closed for good, and says so', async () => {
    const { end, said } = await linked(410);

    expect(await end).toBe(LinkEnd.Closed);
    expect(said.join()).toContain('closed for good');
  });

  it('keeps trying on any other refusal, and says which one', async () => {
    const { said, abort } = await linked(503);
    await vi.waitFor(() => expect(said.join()).toContain('503'));

    abort.abort();
  });
});

const HOUR_MS = 3_600_000;

const answering = { token: async () => ({ reply: Reply.Token, token: 't', origin: 'https://x.test' }) } as unknown as HostApi;

async function running(over: Partial<KeepLinked>) {
  const abort = new AbortController();
  void keepLinked({ id: 'abcdefghij', privateKey: (await hostKeyPair()).privateKey, version: '0', platform: 'darwin', heartbeatMs: 5, signal: abort.signal, api: answering, say: () => undefined, now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), connect: () => ({ close: () => undefined }), ...over });

  return abort;
}

describe('a link that must come back by itself', () => {
  it('gives up on a request that is never answered, and asks again', async () => {
    let asked = 0;
    const server = createServer((socket) => {
      socket.on('error', () => undefined);
      socket.on('data', () => void asked++);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const api = hostApi(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, fetch, 200);

    const abort = await running({ api });
    await vi.waitFor(() => expect(asked).toBeGreaterThan(1), { timeout: 3000 });

    abort.abort();
    server.close();
  });

  it('connects again at once when the computer wakes from sleep', async () => {
    let now = 0;
    let naps = 0;
    const closed: number[] = [];
    const opened: number[] = [];
    const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(() => ((now += ++naps === 2 ? HOUR_MS : ms), resolve()), 1));

    const abort = await running({ heartbeatMs: 60_000, now: () => now, sleep, connect: () => {
      const nth = opened.push(naps);

      return { close: () => void closed.push(nth) };
    } });
    await vi.waitFor(() => expect(opened).toHaveLength(2));

    expect(closed).toEqual([1]);
    expect(opened[1]).toBeLessThan(5);
    abort.abort();
  });

  it('is not dropped by a late goodbye from the connection it replaced', async () => {
    let now = 0;
    let naps = 0;
    const openings: Opening[] = [];
    const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(() => ((now += ++naps === 2 ? HOUR_MS : ms), resolve()), 1));

    const abort = await running({ heartbeatMs: 10_000, now: () => now, sleep, connect: (opening) => (openings.push(opening), { close: () => undefined }) });
    await vi.waitFor(() => expect(openings).toHaveLength(2));
    openings[0].onEnded();
    const before = naps;
    await vi.waitFor(() => expect(naps).toBeGreaterThan(before + 6));

    expect(openings).toHaveLength(2);
    abort.abort();
  });

  const counting = () => {
    let now = 0;

    return { now: () => now, sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(() => ((now += ms), resolve()), 1)) };
  };

  it('asks again within seconds while the network is not back', async () => {
    const clock = counting();
    const asked: number[] = [];
    const api = { token: async () => (asked.push(clock.now()), { reply: Reply.Unreachable }) } as unknown as HostApi;

    const abort = await running({ ...clock, heartbeatMs: 60_000, api });
    await vi.waitFor(() => expect(asked.length).toBeGreaterThan(2));

    expect(asked[2]).toBeLessThanOrEqual(5_000);
    abort.abort();
  });

  it('connects again within seconds when the connection ends', async () => {
    const clock = counting();
    const opened: number[] = [];

    const abort = await running({ ...clock, heartbeatMs: 60_000, connect: ({ onEnded }) => {
      opened.push(clock.now()) === 1 && queueMicrotask(() => onEnded());

      return { close: () => undefined };
    } });
    await vi.waitFor(() => expect(opened).toHaveLength(2));

    expect(opened[1]).toBeLessThanOrEqual(10_000);
    abort.abort();
  });
});
