import { describe, expect, it } from 'vitest';
import { PROOF_HEADER } from '../../../packages/share-protocol/src/host-proof';
import { hostApi, Reply } from './api';

const WEB = 'https://oh.feega.app/';

type Call = { url: string; init: RequestInit };

function api(respond: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const send = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });

    return respond({ url, init });
  }) as unknown as typeof fetch;

  return { calls, host: hostApi(WEB, send) };
}

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('hostApi.pair', () => {
  it('sends the public key with the signed-in bearer and gets the code back', async () => {
    const { host, calls } = api(() => reply(201, { id: 'abcdefghij', code: 'ABCD-2345', expiresIn: 900 }));

    const paired = await host.pair('bearer-1', { name: 'Mac', publicKey: 'pk', platform: 'darwin', version: '0.9.0' });

    expect(paired).toEqual({ id: 'abcdefghij', code: 'ABCD-2345' });
    expect(calls[0].url).toBe('https://oh.feega.app/api/v1/me/hosts/pair');
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe('Bearer bearer-1');
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ name: 'Mac', publicKey: 'pk' });
  });

  it('says why a pairing was refused', async () => {
    const { host } = api(() => reply(403, { error: 'not_allowed' }));

    expect(await host.pair('b', { name: 'Mac', publicKey: 'pk', platform: 'x', version: '1' })).toEqual({ refused: 'not_allowed' });
  });
});

describe('hostApi.token', () => {
  const ask = (status: number, body: unknown) => api(() => reply(status, body)).host.token('abcdefghij', 'proof-1', { version: '0.9.0', platform: 'linux' });

  it('sends the proof header and returns the token and the visitor origin', async () => {
    const { host, calls } = api(() => reply(200, { token: 't', origin: 'http://abcdefghij.localhost:8787', expiresIn: 600 }));

    expect(await host.token('abcdefghij', 'proof-1', { version: '0.9.0', platform: 'linux' })).toEqual({ reply: Reply.Token, token: 't', origin: 'http://abcdefghij.localhost:8787' });
    expect((calls[0].init.headers as Record<string, string>)[PROOF_HEADER]).toBe('proof-1');
    expect(calls[0].url).toBe('https://oh.feega.app/api/v1/hosts/abcdefghij/token');
  });

  it.each([
    [202, { status: 'waiting' }, Reply.Waiting],
    [403, { error: 'remote_off' }, Reply.RemoteOff],
    [410, { error: 'host_revoked' }, Reply.Revoked],
    [401, { error: 'invalid_proof' }, Reply.Refused]
  ])('maps %s to %s', async (status, body, expected) => {
    expect(await ask(status, body)).toEqual({ reply: expected });
  });

  it('calls a server that is down or answers nonsense unreachable, never revoked', async () => {
    const down = hostApi(WEB, (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch);

    expect(await down.token('abcdefghij', 'p', { version: '1', platform: 'x' })).toEqual({ reply: Reply.Unreachable });
    expect(await ask(502, 'bad gateway')).toEqual({ reply: Reply.Unreachable });
  });
});

describe('hostApi.revoke', () => {
  it('deletes the host with the signed-in bearer', async () => {
    const { host, calls } = api(() => reply(200, { ok: true }));

    expect(await host.revoke('bearer-1', 'abcdefghij')).toBe(true);
    expect(calls[0].url).toBe('https://oh.feega.app/api/v1/me/hosts/abcdefghij');
    expect(calls[0].init.method).toBe('DELETE');
  });
});
