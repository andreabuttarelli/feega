import { describe, expect, it } from 'vitest';
import { hostKeyPair } from './host-proof';
import { hostAccept, type Channel } from './seal';
import { sealedClient } from './seal-client';

const HOST = 'abcdefghij';

async function rig(pinned?: string) {
  const identity = await hostKeyPair();
  const toHost: string[] = [];
  const got: string[] = [];
  const client = sealedClient({ hostKey: pinned ?? identity.publicKey, hostId: HOST, send: (text) => void toHost.push(text), deliver: (text) => void got.push(text) });
  client.begin();
  const hello = JSON.parse(toHost[0]);
  const accepted = (await hostAccept(identity, HOST, hello))!;

  return { client, toHost, got, accepted, channel: accepted.channel as Channel };
}

describe('the client side of a sealed conversation', () => {
  it('says hello, then sends and receives only sealed text', async () => {
    const { client, toHost, got, accepted, channel } = await rig();

    await client.receive(JSON.stringify({ kind: 'e2ee', ...accepted.welcome }));
    client.say('{"kind":"edit"}');
    await client.receive(channel.sealText('{"kind":"saved"}'));

    expect(channel.openText(toHost[1])).toBe('{"kind":"edit"}');
    expect(toHost[1]).not.toContain('edit');
    expect(got).toEqual(['{"kind":"saved"}']);
  });

  it('holds what it wants to say until the host has answered', async () => {
    const { client, toHost, accepted, channel } = await rig();

    client.say('first');
    expect(toHost).toHaveLength(1);

    await client.receive(JSON.stringify({ kind: 'e2ee', ...accepted.welcome }));

    expect(channel.openText(toHost[1])).toBe('first');
  });

  it('refuses a host that is not the one it was told to expect, and never sends anything after', async () => {
    const other = await hostKeyPair();
    const { client, toHost, got, accepted } = await rig(other.publicKey);

    await client.receive(JSON.stringify({ kind: 'e2ee', ...accepted.welcome }));
    client.say('secret');

    expect(client.state()).toBe('refused');
    expect(toHost).toHaveLength(1);
    expect(got).toEqual([]);
  });
});
