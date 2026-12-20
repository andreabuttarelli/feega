import { describe, expect, it } from 'vitest';
import { pair, parsePairing } from './host-pair';

describe('parsePairing', () => {
  it('reads the QR payload', () => {
    expect(parsePairing('feega://pair?host=192.168.1.4&port=5123&token=abc')).toEqual({ host: '192.168.1.4', port: 5123, token: 'abc' });
  });

  it.each(['https://feega.app', 'feega://pair?host=h&port=x&token=t', 'feega://pair?host=h&port=1', 'nonsense', 'feega://signin'])('refuses %s', (text) => {
    expect(parsePairing(text)).toBeNull();
  });
});

describe('pair', () => {
  const offer = { host: '10.0.0.2', port: 4000, token: 'tok' };

  it('trades the token for a socket url', async () => {
    const calls: [string, unknown][] = [];
    const send = async (url: string, init: unknown) => (calls.push([url, init]), { ok: true, json: async () => ({ session: 's1' }) });

    expect(await pair(offer, send as never)).toEqual({ url: 'ws://10.0.0.2:4000/phone?session=s1' });
    expect(calls[0][0]).toBe('http://10.0.0.2:4000/pair');
    expect(JSON.parse((calls[0][1] as { body: string }).body)).toEqual({ token: 'tok' });
  });

  it('says so when the host refuses the code', async () => {
    const send = async () => ({ ok: false, json: async () => ({}) });

    await expect(pair(offer, send as never)).rejects.toThrow(/code/i);
  });
});
