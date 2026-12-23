import { describe, expect, it } from 'vitest';
import { timed, type Fetcher } from './timed-http';

const hangs: Fetcher = (_url, init) =>
  new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
  });

describe('a provider call that never answers', () => {
  it('fails once its time is up instead of holding the reaper', async () => {
    const http = timed(hangs, 20);

    await expect(http('https://provider.test/instances', { method: 'GET', headers: {} })).rejects.toBeDefined();
  });

  it('passes a quick answer through', async () => {
    const http = timed(async () => ({ status: 200, json: async () => ({ ok: true }) }), 1000);

    const reply = await http('https://provider.test/instances', { method: 'GET', headers: {} });

    expect(await reply.json()).toEqual({ ok: true });
  });
});
