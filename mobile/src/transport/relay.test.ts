import { describe, expect, it, vi } from 'vitest';
import { HostKind, SEND_LIMIT_MS, attachHost, listHosts, relayLinkOf, webFetch } from './relay';

const api = (replies: Record<string, unknown>) => {
  const calls: { url: string; method: string; auth: string | null }[] = [];
  const send = async (url: string, init: { method?: string; headers: Record<string, string> }) => {
    calls.push({ url, method: init.method ?? 'GET', auth: init.headers.authorization ?? null });
    const key = Object.keys(replies).find((k) => url.endsWith(k))!;

    return { ok: true, status: 200, json: async () => replies[key], headers: new Headers() };
  };

  return { send: send as never, calls };
};

describe('listHosts', () => {
  it('reads the machines of the account with the bearer token', async () => {
    const { send, calls } = api({
      '/api/v1/hosts': { machines: [{ id: 'h1', name: 'Studio Mac', kind: 'own', online: true }, { id: 'h2', name: 'Cloud 1', kind: 'cloud', online: false }] }
    });
    const hosts = await listHosts({ base: 'https://oh.feega.app', token: 'jwt', send });

    expect(calls[0]).toEqual({ url: 'https://oh.feega.app/api/v1/hosts', method: 'GET', auth: 'Bearer jwt' });
    expect(hosts).toEqual([
      { id: 'h1', name: 'Studio Mac', kind: HostKind.Own, online: true, projectId: null, lastSeenAt: null, platform: null },
      { id: 'h2', name: 'Cloud 1', kind: HostKind.Cloud, online: false, projectId: null, lastSeenAt: null, platform: null }
    ]);
  });

  it('names a computer without its network ending', async () => {
    const { send } = api({ '/api/v1/hosts': { machines: [{ id: 'h1', name: 'andreas-mac-mini.home', kind: 'own', online: true }] } });

    expect((await listHosts({ base: 'https://oh.feega.app', token: 'jwt', send }))[0].name).toBe('andreas mac mini');
  });

  it('carries the project a machine is linked to', async () => {
    const { send } = api({ '/api/v1/hosts': { machines: [{ id: 'h1', name: 'Studio Mac', kind: 'own', online: true, projectId: 'p1' }] } });
    const [host] = await listHosts({ base: 'https://oh.feega.app', token: 'jwt', send });

    expect(host.projectId).toBe('p1');
  });
});

describe('attachHost', () => {
  it('asks the API for a visitor ticket', async () => {
    const { send, calls } = api({ '/api/v1/hosts/h1/attach': { url: 'https://s-h1.example.app/__feega/auth?token=t&next=%2F', role: 'editor', expiresIn: 600 } });
    const ticket = await attachHost({ base: 'https://oh.feega.app', token: 'jwt', send }, 'h1');

    expect(calls[0]).toMatchObject({ url: 'https://oh.feega.app/api/v1/hosts/h1/attach', method: 'POST' });
    expect(ticket.url).toContain('/__feega/auth');
    expect(ticket.ownerGrant).toBeNull();
  });

  it('carries the owner grant when the account owns the computer', async () => {
    const { send } = api({ '/api/v1/hosts/h1/attach': { url: 'https://s-h1.example.app/__feega/auth?token=t', ownerGrant: 'grant-1' } });

    expect((await attachHost({ base: 'https://oh.feega.app', token: 'jwt', send }, 'h1')).ownerGrant).toBe('grant-1');
  });
});

describe('relayLinkOf', () => {
  it('turns the visit cookie into a socket on the same origin', async () => {
    const headers = new Headers({ 'set-cookie': 'feega_visit=abc123; Path=/; HttpOnly; Secure; SameSite=None' });
    const send = async () => ({ ok: true, status: 302, headers, json: async () => ({}) });

    expect(await relayLinkOf('https://s-h1.example.app/__feega/auth?token=t&next=%2F', send as never)).toEqual({
      url: 'wss://s-h1.example.app/feega-host',
      headers: { cookie: 'feega_visit=abc123' },
      seal: undefined
    });
  });

  it('asks the socket to be sealed with the host key the address carries, which never went to the relay', async () => {
    const headers = new Headers({ 'set-cookie': 'feega_visit=abc123; Path=/' });
    const send = async () => ({ ok: true, status: 302, headers, json: async () => ({}) });
    const key = 'k'.repeat(43);

    const target = await relayLinkOf(`https://abcdefghij.example.app/__feega/auth?token=t&next=%2F#hk=${key}`, send as never);

    expect(target.seal).toEqual({ hostKey: key, hostId: 'abcdefghij' });
  });

  it('asks to claim the computer with the grant, inside the sealed channel and never in the address', async () => {
    const headers = new Headers({ 'set-cookie': 'feega_visit=abc123; Path=/' });
    const send = async () => ({ ok: true, status: 302, headers, json: async () => ({}) });

    const target = await relayLinkOf('https://abcdefghij.example.app/__feega/auth?token=t#hk=' + 'k'.repeat(43), send as never, 'grant-1');

    expect(target.owner).toEqual({ grant: 'grant-1' });
    expect(target.url).not.toContain('grant-1');
  });

  it('works for a relay you run, from the link feega relay token prints', async () => {
    const headers = new Headers({ 'set-cookie': 'feega_visit=abc123; Path=/' });
    const send = async () => ({ ok: true, status: 302, headers, json: async () => ({}) });

    const target = await relayLinkOf('http://abcdefghij.my.relay:8443/__feega/auth?token=t', send as never);

    expect(target.url).toBe('ws://abcdefghij.my.relay:8443/feega-host');
    expect(target.seal).toBeUndefined();
  });

  it('fails when the relay sets no cookie', async () => {
    const send = async () => ({ ok: false, status: 401, headers: new Headers(), json: async () => ({}) });

    await expect(relayLinkOf('https://s-h1.example.app/__feega/auth?token=t', send as never)).rejects.toThrow(/relay/i);
  });
});

describe('webFetch', () => {
  it('gives up on a call that never answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string, init: { signal: AbortSignal }) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted')))));
    const pending = expect(webFetch('https://oh.test/x', { headers: {} })).rejects.toThrow('aborted');

    await vi.advanceTimersByTimeAsync(SEND_LIMIT_MS + 1);
    await pending;

    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
