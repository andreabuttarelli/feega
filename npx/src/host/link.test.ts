import { describe, expect, it, vi } from 'vitest';
import { hostKeyPair } from '../../../packages/share-protocol/src/host-proof';
import { Reply, type HostApi } from './api';
import { keepLinked } from './link';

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
