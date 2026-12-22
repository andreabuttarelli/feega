import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { openBook, type BookStorage } from './device-book';
import { enroll, newKeys, reconnect, sealedLive, wait, type Offer } from './fake-phone';
import { Pairing } from './pairing';
import type { Peer } from './phone-session';
import { phoneServer, type PhoneServer } from './phone-server';
import { proofText } from './proof';

let server: PhoneServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

const memory = (): BookStorage => {
  let text: string | null = null;

  return { read: () => text, write: (next) => void (text = next) };
};

async function started(storage: BookStorage = memory()) {
  const peers: Peer[] = [];
  const heard: string[] = [];
  const book = await openBook(storage);
  server = phoneServer({
    book,
    pairing: new Pairing(),
    adopt: (peer) => {
      peers.push(peer);
      peer.on('message', (data) => heard.push(String(data)));
    },
    address: () => '127.0.0.1',
    names: () => ['ada-mac.local']
  });

  return { server, peers, heard, book, storage };
}

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

const opened = async (s: Awaited<ReturnType<typeof started>>) => (await s.server.openPairing()) as Offer;

describe('the phone listener', () => {
  it('does not listen while no phone is paired and pairing is closed', async () => {
    const s = await started();
    const port = await freePort();
    s.book.setPort(port);
    await s.server.start();

    expect(s.server.offer()).toBeNull();
    expect(await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)).toBe(false);
  });

  it('pairs a phone once, then lets it back in by proving its key', async () => {
    const s = await started();
    const { live, paired } = await enroll(await opened(s));
    live.close();
    await live.closed;
    const again = await reconnect(paired);
    await again.until((heard) => heard.some((m) => m.kind === 'phone-ready'));

    expect(again.heard.map((m) => m.kind)).toEqual(['phone-challenge', 'phone-ready']);
    expect(s.server.devices()).toHaveLength(1);
    expect(s.book.find(paired.deviceId)?.lastUsedAt).not.toBeNull();
    again.close();
  });

  it('refuses a second phone with the same one-time code', async () => {
    const s = await started();
    const offer = await opened(s);
    await enroll(offer);
    const second = await sealedLive(`ws://${offer.host}:${offer.port}/phone?enroll=1`, offer.hostKey, offer.hostId).catch(() => null);

    expect(second).toBeNull();
    expect(s.server.devices()).toHaveLength(1);
  });

  it('refuses a device the host does not know', async () => {
    const s = await started();
    const offer = await opened(s);
    const stranger = await reconnect({ deviceId: 'ghost', hostId: offer.hostId, hostKey: offer.hostKey, host: offer.host, port: offer.port, keys: newKeys() });
    await stranger.until((heard) => heard.length > 0);

    expect(stranger.refusal()).toBe('unknown-device');
    expect(s.peers).toHaveLength(0);
  });

  it('refuses an answer signed with another key', async () => {
    const s = await started();
    const { paired } = await enroll(await opened(s));
    const impostor = newKeys();
    const live = await reconnect(paired, (challenge) => impostor.sign(proofText(paired.hostId, paired.deviceId, challenge)));
    await live.until((heard) => heard.some((m) => m.kind === 'phone-refused'));

    expect(live.refusal()).toBe('bad-proof');
    expect(s.peers).toHaveLength(1);
  });

  it('refuses a web page: any request that carries an Origin', async () => {
    const s = await started();
    const offer = await opened(s);

    await expect(sealedLive(`ws://${offer.host}:${offer.port}/phone?enroll=1`, offer.hostKey, offer.hostId, { origin: 'http://evil.test' })).rejects.toThrow();
  });

  it('refuses a name that is not this computer', async () => {
    const s = await started();
    const offer = await opened(s);

    await expect(sealedLive(`ws://${offer.host}:${offer.port}/phone?enroll=1`, offer.hostKey, offer.hostId, { host: `rebind.test:${offer.port}` })).rejects.toThrow();
  });

  it('answers plain http with nothing and allows no cross-origin read', async () => {
    const s = await started();
    const offer = await opened(s);
    const reply = await fetch(`http://${offer.host}:${offer.port}/pair`, { method: 'POST', body: JSON.stringify({ token: offer.token }), headers: { origin: 'http://evil.test' } });

    expect(reply.status).toBe(404);
    expect(reply.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('refuses to enroll when pairing is closed', async () => {
    const s = await started();
    const offer = await opened(s);
    await s.server.closePairing();
    await s.server.openPairing();
    await s.server.closePairing();

    await expect(sealedLive(`ws://${offer.host}:${offer.port}/phone?enroll=1`, offer.hostKey, offer.hostId)).rejects.toThrow();
  });

  it('ends a live session at once when its phone is removed, and the key stops working', async () => {
    const s = await started();
    const offer = await opened(s);
    const { live, paired } = await enroll(offer);
    await s.server.remove(paired.deviceId);
    await live.until((heard) => heard.some((m) => m.kind === 'phone-refused'));
    await s.server.openPairing();
    const retry = await reconnect(paired);
    await retry.until((heard) => heard.some((m) => m.kind === 'phone-refused'));

    expect(live.refusal()).toBe('removed');
    expect(retry.refusal()).toBe('unknown-device');
  });

  it('stays on for a paired phone after the pairing page is closed, and off when the last one is removed', async () => {
    const s = await started();
    const offer = await opened(s);
    const { paired } = await enroll(offer);
    await s.server.closePairing();
    const back = await reconnect(paired);
    await back.until((heard) => heard.some((m) => m.kind === 'phone-ready'));
    back.close();
    await s.server.remove(paired.deviceId);

    await expect(reconnect(paired)).rejects.toThrow();
  });

  it('comes back on the same port after the editor restarts, with the phone still paired', async () => {
    const first = await started();
    const offer = await opened(first);
    const { paired } = await enroll(offer);
    await first.server.close();
    const second = await started(first.storage);
    await second.server.start();
    const back = await reconnect(paired);
    await back.until((heard) => heard.some((m) => m.kind === 'phone-ready'));

    expect(second.book.port).toBe(offer.port);
    expect(back.refusal()).toBeNull();
  });

  it('hands a message to the editor once even when the phone resends it after a reconnection', async () => {
    const s = await started();
    const { live, paired } = await enroll(await opened(s));
    live.say({ kind: 'ai-send', text: 'hi', cid: 'm1' });
    await live.until((heard) => heard.some((m) => m.kind === 'phone-ack'));
    live.close();
    await live.closed;
    const back = await reconnect(paired);
    await back.until((heard) => heard.some((m) => m.kind === 'phone-ready'));
    back.say({ kind: 'ai-send', text: 'hi', cid: 'm1' });
    await back.until((heard) => heard.some((m) => m.kind === 'phone-ack'));
    await wait(() => false, 5);

    expect(s.heard.filter((text) => text.includes('"hi"'))).toHaveLength(1);
  });

  it('sends what the editor says to the phone, sealed', async () => {
    const s = await started();
    const { live } = await enroll(await opened(s));
    s.peers[0].send(JSON.stringify({ kind: 'ai-chats', chats: [] }));
    await live.until((heard) => heard.some((m) => m.kind === 'ai-chats'));

    expect(live.heard.at(-1)).toEqual({ kind: 'ai-chats', chats: [] });
  });
});
