import { describe, expect, it, vi } from 'vitest';
import { hostKeyPair } from '../../../packages/share-protocol/src/host-proof';
import { Reply, type HostApi } from './api';
import { keepLinked, LinkEnd } from './link';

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
