import { describe, expect, it } from 'vitest';
import { hostKeyPair } from './host-proof';
import { Side, clientStart, clientFinish, hostAccept, isSealed, type Channel, type SealedChannel } from './seal';

const HOST = 'abcdefghij';
const SECRET_TEXT = 'rename the hero to SECRET-MARKER-42';

async function pair(): Promise<{ client: Channel; host: SealedChannel; identity: Awaited<ReturnType<typeof hostKeyPair>> }> {
  const identity = await hostKeyPair();
  const start = clientStart();
  const accepted = await hostAccept(identity, HOST, start.hello);
  const client = accepted && (await clientFinish(identity.publicKey, HOST, start, accepted.welcome));
  if (!accepted || !client) {
    throw new Error('handshake failed');
  }

  return { client, host: accepted.channel, identity };
}

describe('end to end encryption between a client and a host', () => {
  it('carries a message as large as a whole chat history', async () => {
    const { client, host } = await pair();
    const history = 'x'.repeat(400_000);

    expect(host.openText(client.sealText(history))).toBe(history);
    expect(client.openText(host.sealText(history)!)).toBe(history);
  });

  it('carries text both ways and shows nothing readable on the wire', async () => {
    const { client, host } = await pair();

    const wire = client.sealText(SECRET_TEXT);

    expect(isSealed(wire)).toBe(true);
    expect(wire).not.toContain('SECRET');
    expect(host.openText(wire)).toBe(SECRET_TEXT);
    expect(client.openText(host.sealText('ok, done')!)).toBe('ok, done');
  });

  it('seals the same text differently each time', async () => {
    const { client } = await pair();

    expect(client.sealText('same')).not.toBe(client.sealText('same'));
  });

  it('refuses a welcome signed by a key that is not the host key it expected', async () => {
    const real = await hostKeyPair();
    const relayInTheMiddle = await hostKeyPair();
    const start = clientStart();
    const forged = await hostAccept(relayInTheMiddle, HOST, start.hello);

    expect(forged && (await clientFinish(real.publicKey, HOST, start, forged.welcome))).toBeNull();
  });

  it('refuses a welcome made for another host id or another hello', async () => {
    const identity = await hostKeyPair();
    const start = clientStart();
    const other = clientStart();
    const forOther = await hostAccept(identity, HOST, other.hello);
    const forHost = await hostAccept(identity, 'bcdefghijk', start.hello);

    expect(forOther && (await clientFinish(identity.publicKey, HOST, start, forOther.welcome))).toBeNull();
    expect(forHost && (await clientFinish(identity.publicKey, HOST, start, forHost.welcome))).toBeNull();
  });

  it('refuses a hello that is not a key', async () => {
    const identity = await hostKeyPair();

    expect(await hostAccept(identity, HOST, { eph: 'short' })).toBeNull();
  });

  it('drops a tampered message, a replayed one, and one sent back to its sender', async () => {
    const { client, host } = await pair();
    const first = client.sealText('one');

    expect(host.openText(first.slice(0, -2) + (first.endsWith('AA') ? 'BB' : 'AA'))).toBeNull();
    expect(host.openText(first)).toBe('one');
    expect(host.openText(first)).toBeNull();
    expect(client.openText(client.sealText('echo'))).toBeNull();
  });

  it('keeps two sessions apart', async () => {
    const a = await pair();
    const b = await pair();

    expect(b.host.openText(a.client.sealText('for a'))).toBeNull();
  });

  it('ignores text that is not a sealed message', async () => {
    const { host } = await pair();

    expect(isSealed('{"kind":"edit"}')).toBe(false);
    expect(host.openText('s1.not-base64-%%%')).toBeNull();
    expect(host.openText('s1.')).toBeNull();
  });

  it('names the two sides', () => {
    expect(Side.Client).not.toBe(Side.Host);
  });
});
