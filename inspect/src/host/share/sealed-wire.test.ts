import { describe, expect, it } from 'vitest';
import { hostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { clientFinish, clientStart, type Channel } from '../../../../packages/share-protocol/src/seal';
import { openWire, sealedWire } from './sealed-wire';

const HOST = 'abcdefghij';

async function connected() {
  const identity = await hostKeyPair();
  const wire = sealedWire({ identity, hostId: HOST });
  const sent: string[] = [];
  const delivered: string[] = [];
  const send = (text: string) => void sent.push(text);
  const deliver = (text: string) => void delivered.push(text);

  const start = clientStart();
  await wire.fromVisitor(JSON.stringify({ kind: 'e2ee', ...start.hello }), send, deliver);
  const welcome = JSON.parse(sent[0]);
  const client = (await clientFinish(identity.publicKey, HOST, start, welcome)) as Channel;

  return { wire, sent, delivered, send, deliver, client, identity };
}

describe('the sealed wire of an editor socket', () => {
  it('answers the hello of a client with a welcome signed by the host key', async () => {
    const { client } = await connected();

    expect(client).not.toBeNull();
  });

  it('hands the host only what a client sealed, and seals what the host says', async () => {
    const { wire, sent, delivered, send, deliver, client } = await connected();

    await wire.fromVisitor(client.sealText('{"kind":"edit"}'), send, deliver);
    wire.toVisitor('{"kind":"saved"}', send);

    expect(delivered).toEqual(['{"kind":"edit"}']);
    expect(client.openText(sent[1])).toBe('{"kind":"saved"}');
    expect(sent[1]).not.toContain('saved');
  });

  it('drops plain text from a client once the channel is up', async () => {
    const { wire, delivered, send, deliver } = await connected();

    await wire.fromVisitor('{"kind":"edit"}', send, deliver);

    expect(delivered).toEqual([]);
  });

  it('holds what the host says until the client has said hello, then sends it sealed', async () => {
    const identity = await hostKeyPair();
    const wire = sealedWire({ identity, hostId: HOST });
    const sent: string[] = [];
    const send = (text: string) => void sent.push(text);

    wire.toVisitor('{"kind":"state"}', send);
    expect(sent).toEqual([]);

    const start = clientStart();
    await wire.fromVisitor(JSON.stringify({ kind: 'e2ee', ...start.hello }), send, () => undefined);
    const client = (await clientFinish(identity.publicKey, HOST, start, JSON.parse(sent[0]))) as Channel;

    expect(client.openText(sent[1])).toBe('{"kind":"state"}');
  });

  it('ignores a client that never says hello', async () => {
    const identity = await hostKeyPair();
    const wire = sealedWire({ identity, hostId: HOST });
    const sent: string[] = [];
    const delivered: string[] = [];

    await wire.fromVisitor('{"kind":"edit"}', (text) => void sent.push(text), (text) => void delivered.push(text));

    expect(sent).toEqual([]);
    expect(delivered).toEqual([]);
  });

  it('serves a client that does not seal when the host allows plain text, and still seals for one that does', async () => {
    const identity = await hostKeyPair();
    const plainWire = sealedWire({ identity, hostId: HOST, allowPlain: true });
    const sent: string[] = [];
    const delivered: string[] = [];
    const send = (text: string) => void sent.push(text);

    plainWire.toVisitor('{"kind":"state"}', send);
    await plainWire.fromVisitor('{"kind":"edit"}', send, (text) => void delivered.push(text));
    plainWire.toVisitor('{"kind":"saved"}', send);

    expect(delivered).toEqual(['{"kind":"edit"}']);
    expect(sent).toEqual(['{"kind":"state"}', '{"kind":"saved"}']);

    const sealedOne = sealedWire({ identity, hostId: HOST, allowPlain: true });
    const out: string[] = [];
    const start = clientStart();
    await sealedOne.fromVisitor(JSON.stringify({ kind: 'e2ee', ...start.hello }), (text) => void out.push(text), () => undefined);

    expect(JSON.parse(out[0]).kind).toBe('e2ee');
  });

  it('passes text through when the host does not seal', async () => {
    const sent: string[] = [];
    const delivered: string[] = [];

    await openWire.fromVisitor('a', (text) => void sent.push(text), (text) => void delivered.push(text));
    openWire.toVisitor('b', (text) => void sent.push(text));

    expect(delivered).toEqual(['a']);
    expect(sent).toEqual(['b']);
  });
});
