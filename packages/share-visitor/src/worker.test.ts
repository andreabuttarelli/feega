import { describe, expect, it } from 'vitest';
import { bridgeAsk, routable, type BridgeClient } from './worker';

const ORIGIN = 'https://abc.sessions.test';
const request = (over: Partial<{ method: string; destination: string; url: string; mode: string }> = {}) => ({ method: 'GET', destination: 'script', url: `${ORIGIN}/app.js`, mode: 'no-cors', ...over });

describe('which requests the worker takes over', () => {
  it.each(['script', 'style', 'image', 'font', 'audio', 'video', 'track', 'manifest', 'worker'])('takes a plain %s', (destination) => {
    expect(routable(request({ destination }), ORIGIN)).toBe(true);
  });

  it.each([
    ['a page', { destination: 'document' }],
    ['a frame', { destination: 'iframe' }],
    ['a script fetch', { destination: '' }],
    ['a post', { method: 'POST' }],
    ['another origin', { url: 'https://cdn.test/app.js' }],
    ['our own endpoints', { url: `${ORIGIN}/__feega/p2p/offer` }],
    ['the auth endpoint', { url: `${ORIGIN}/__feega/auth` }]
  ])('leaves %s to the relay', (_name, over) => {
    expect(routable(request(over), ORIGIN)).toBe(false);
  });
});

function client(reply: (message: unknown) => unknown | Promise<unknown> | 'silent'): BridgeClient {
  return {
    ask: (message) =>
      new Promise((resolve) => {
        Promise.resolve(reply(message)).then((value) => value !== 'silent' && resolve(value));
      })
  };
}

describe('asking the page bridge', () => {
  it('turns a bridge reply into a response without cookies', async () => {
    const bridge = client(() => ({ status: 200, headers: { 'content-type': 'text/css', 'set-cookie': 'a=1' }, body: new TextEncoder().encode('x{}').buffer }));

    const response = await bridgeAsk(bridge, '/a.css', { accept: 'text/css' }, 100);

    expect(response?.status).toBe(200);
    expect(response?.headers.get('content-type')).toBe('text/css');
    expect(response?.headers.get('set-cookie')).toBeNull();
    expect(await response?.text()).toBe('x{}');
  });

  it('builds a bodyless response for a status that cannot carry one', async () => {
    const bridge = client(() => ({ status: 304, headers: {}, body: new ArrayBuffer(0) }));

    expect((await bridgeAsk(bridge, '/a.css', {}, 100))?.status).toBe(304);
  });

  it('gives nothing when the bridge reports an error, so the relay is used', async () => {
    expect(await bridgeAsk(client(() => ({ error: 'closed' })), '/a.css', {}, 100)).toBeNull();
  });

  it('gives nothing when the bridge stays silent past the deadline', async () => {
    expect(await bridgeAsk(client(() => 'silent'), '/a.css', {}, 30)).toBeNull();
  });

  it('gives nothing when the bridge sends something unexpected', async () => {
    expect(await bridgeAsk(client(() => 'nonsense'), '/a.css', {}, 100)).toBeNull();
  });
});
