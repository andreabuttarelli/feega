import { describe, expect, it } from 'vitest';
import { Audience, verifyToken } from './token';
import { Mint, clientLink, isRelayLink, mintToken, originOf, relayHostUrl } from './operator';

const KEY = 'operator-key-for-tests';
const SID = 'abcdefghij';
const NOW_S = Math.floor(Date.now() / 1000);

describe('a link from feega relay token', () => {
  it('is recognised, with or without the host key, and nothing else is', () => {
    expect(isRelayLink(`https://${SID}.my.relay:8443/__feega/auth?token=t#hk=K`)).toBe(true);
    expect(isRelayLink(`http://${SID}.localhost:8787/__feega/auth?token=t`)).toBe(true);
    expect(isRelayLink(`https://${SID}.my.relay/other?token=t`)).toBe(false);
    expect(isRelayLink(`https://${SID}.my.relay/__feega/auth`)).toBe(false);
    expect(isRelayLink('javascript:alert(1)')).toBe(false);
    expect(isRelayLink('not a link')).toBe(false);
  });
});

describe('tokens the operator of a relay signs', () => {
  it('mints a host token the relay accepts for that host only', async () => {
    const token = await mintToken({ key: KEY, kind: Mint.Host, sid: SID, nowS: NOW_S });
    const verified = await verifyToken(token, KEY, NOW_S);

    expect(verified.ok && verified.claims).toMatchObject({ sid: SID, role: 'host', aud: Audience.Host, perm: true });
  });

  it('mints a client ticket with the chosen role, name and lifetime', async () => {
    const token = await mintToken({ key: KEY, kind: Mint.Client, sid: SID, role: 'viewer', name: 'Ada', ttlS: 3600, nowS: NOW_S });
    const verified = await verifyToken(token, KEY, NOW_S);

    expect(verified.ok && verified.claims).toMatchObject({ sid: SID, role: 'viewer', name: 'Ada', aud: Audience.Auth, exp: NOW_S + 3600, sx: NOW_S + 3600 });
  });

  it('is refused by a relay holding another key', async () => {
    const token = await mintToken({ key: KEY, kind: Mint.Host, sid: SID, nowS: NOW_S });

    expect((await verifyToken(token, 'another-key', NOW_S)).ok).toBe(false);
  });

  it('refuses to sign without a key', async () => {
    await expect(mintToken({ key: '', kind: Mint.Host, sid: SID })).rejects.toThrow(/key/);
  });
});

describe('addresses of a relay you run', () => {
  it('gives the host socket, the visitor origin and the sign-in link of a wss address', () => {
    expect(relayHostUrl('wss://my.relay:8443')).toBe('wss://my.relay:8443/host');
    expect(relayHostUrl('wss://my.relay:8443/host')).toBe('wss://my.relay:8443/host');
    expect(originOf('wss://my.relay:8443/host', SID)).toBe(`https://${SID}.my.relay:8443`);
    expect(originOf('ws://localhost:8787/host', SID)).toBe(`http://${SID}.localhost:8787`);
    expect(clientLink('wss://my.relay:8443', SID, 'tok')).toBe(`https://${SID}.my.relay:8443/__feega/auth?token=tok`);
    expect(clientLink('wss://my.relay:8443', SID, 'tok', 'HOSTKEY')).toBe(`https://${SID}.my.relay:8443/__feega/auth?token=tok#hk=HOSTKEY`);
  });
});
