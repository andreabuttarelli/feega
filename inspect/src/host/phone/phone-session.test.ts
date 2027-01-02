import { ed25519 } from '@noble/curves/ed25519.js';
import { describe, expect, it } from 'vitest';
import { b64url } from '../../../../packages/share-protocol/src/host-proof';
import { openBook, type BookStorage } from './device-book';
import { Pairing } from './pairing';
import { PhoneSession, SessionKind, type Peer } from './phone-session';
import { Challenges, proofText } from './proof';

const memory = (): BookStorage => {
  let text: string | null = null;

  return { read: () => text, write: (next) => void (text = next) };
};

const phone = () => {
  const { secretKey, publicKey } = ed25519.keygen();

  return { publicKey: b64url(publicKey), sign: (text: string) => b64url(ed25519.sign(new TextEncoder().encode(text), secretKey)) };
};

let n = 0;

async function setup() {
  const book = await openBook(memory(), { now: () => 5, random: () => `id${++n}` });
  const pairing = new Pairing({ now: () => 5, random: () => `tok${++n}` });
  const challenges = new Challenges({ now: () => 5, random: () => `chal${++n}` });
  const sent: any[] = [];
  const adopted: Peer[] = [];
  const refused: string[] = [];
  let closed = 0;

  const away = {
    authorOf: () => undefined,
    hears: (text: string | null) => {
      const message = JSON.parse(text ?? 'null');

      return message?.kind === 'ai-chats' && message.chats ? JSON.stringify({ ...message, chats: [{ id: 'away:k:c1' }, ...message.chats] }) : text;
    },
    gone: () => undefined,
    says: (message: { kind?: unknown; chat?: unknown }, phone: { hear: (text: string) => void }) => message.chat === 'away:k:c1' && (phone.hear(JSON.stringify({ kind: 'ai-chat', chat: 'away:k:c1', items: [] })), true)
  };
  const session = (kind: SessionKind, deviceId = '') =>
    new PhoneSession(
      { book, pairing, challenges, where: () => ({ addresses: ['10.0.0.2'], port: 47633, label: 'Ada Mac', local: 'ada-mac.local' }), adopt: (peer) => void adopted.push(peer), refuse: (kind) => void refused.push(kind), elsewhere: away },
      { kind, deviceId },
      { say: (text) => void sent.push(JSON.parse(text)), close: () => void closed++ }
    );

  return { book, pairing, challenges, sent, adopted, refused, session, closed: () => closed };
}

const authed = async (s: Awaited<ReturnType<typeof setup>>) => {
  const key = phone();
  const device = s.book.add({ name: 'Ada iPhone', publicKey: key.publicKey });
  const session = s.session(SessionKind.Device, device.id);
  session.start();
  const challenge = s.sent.at(-1).challenge;
  await session.receive({ kind: 'phone-proof', signature: key.sign(proofText(s.book.hostId, device.id, challenge)) });

  return { key, device, session, challenge };
};

describe('a phone session', () => {
  it('opens for a paired phone that signs the challenge', async () => {
    const s = await setup();
    const { device } = await authed(s);

    expect(s.sent.map((m) => m.kind)).toEqual(['phone-challenge', 'phone-ready']);
    expect(s.adopted).toHaveLength(1);
    expect(s.book.find(device.id)?.lastUsedAt).toBe(5);
  });

  it('refuses an unknown device and closes', async () => {
    const s = await setup();
    const session = s.session(SessionKind.Device, 'nobody');
    session.start();

    expect(s.sent).toEqual([{ kind: 'phone-refused', reason: 'unknown-device' }]);
    expect(s.closed()).toBe(1);
    expect(s.adopted).toHaveLength(0);
  });

  it('refuses a signature from another key', async () => {
    const s = await setup();
    const device = s.book.add({ name: 'x', publicKey: phone().publicKey });
    const session = s.session(SessionKind.Device, device.id);
    session.start();
    await session.receive({ kind: 'phone-proof', signature: phone().sign(proofText(s.book.hostId, device.id, s.sent.at(-1).challenge)) });

    expect(s.sent.at(-1)).toEqual({ kind: 'phone-refused', reason: 'bad-proof' });
    expect(s.adopted).toHaveLength(0);
  });

  it('refuses a recorded answer replayed on a new connection', async () => {
    const s = await setup();
    const { key, device, challenge } = await authed(s);
    const replay = s.session(SessionKind.Device, device.id);
    replay.start();
    await replay.receive({ kind: 'phone-proof', signature: key.sign(proofText(s.book.hostId, device.id, challenge)) });

    expect(s.sent.at(-1)).toEqual({ kind: 'phone-refused', reason: 'bad-proof' });
    expect(s.adopted).toHaveLength(1);
  });

  it('delivers nothing from a phone that has not proven itself', async () => {
    const s = await setup();
    const device = s.book.add({ name: 'x', publicKey: phone().publicKey });
    const session = s.session(SessionKind.Device, device.id);
    session.start();
    await session.receive({ kind: 'ai-send', text: 'hi', cid: 'm1' });

    expect(s.adopted).toHaveLength(0);
  });

  it('pairs a new phone with the one-time token and keeps its key', async () => {
    const s = await setup();
    const key = phone();
    const token = s.pairing.open();
    const session = s.session(SessionKind.Enroll);
    session.start();
    await session.receive({ kind: 'phone-enroll', token, name: 'Ada iPhone', publicKey: key.publicKey });

    const enrolled = s.sent.at(-1);
    expect(enrolled).toMatchObject({ kind: 'phone-enrolled', hostId: s.book.hostId, label: 'Ada Mac', port: 47633 });
    expect(s.book.find(enrolled.deviceId)).toMatchObject({ name: 'Ada iPhone', publicKey: key.publicKey });
    expect(s.adopted).toHaveLength(1);
  });

  it('refuses a wrong token and a used token', async () => {
    const s = await setup();
    const token = s.pairing.open();
    const bad = s.session(SessionKind.Enroll);
    bad.start();
    await bad.receive({ kind: 'phone-enroll', token: 'nope', name: 'x', publicKey: phone().publicKey });
    const first = s.session(SessionKind.Enroll);
    first.start();
    await first.receive({ kind: 'phone-enroll', token, name: 'x', publicKey: phone().publicKey });
    const again = s.session(SessionKind.Enroll);
    again.start();
    await again.receive({ kind: 'phone-enroll', token, name: 'y', publicKey: phone().publicKey });

    expect(s.sent.filter((m) => m.kind === 'phone-refused')).toHaveLength(2);
    expect(s.book.devices()).toHaveLength(1);
  });

  it('refuses to pair a phone with no usable key', async () => {
    const s = await setup();
    const token = s.pairing.open();
    const session = s.session(SessionKind.Enroll);
    session.start();
    await session.receive({ kind: 'phone-enroll', token, name: 'x', publicKey: 'short' });

    expect(s.book.devices()).toHaveLength(0);
  });

  it('stamps the phone as the sender and ignores a via it claims', async () => {
    const s = await setup();
    const { session } = await authed(s);
    const heard: string[] = [];
    s.adopted[0].on('message', (data) => heard.push(String(data)));
    await session.receive({ kind: 'ai-send', text: 'hello', via: 'desktop', origin: 'feega' });

    expect(JSON.parse(heard[0])).toEqual({ kind: 'ai-send', text: 'hello', via: 'phone' });
  });

  it('adds the chats of the other projects and answers for them itself', async () => {
    const s = await setup();
    const { session } = await authed(s);
    const heard: string[] = [];
    s.adopted[0].on('message', (data) => heard.push(String(data)));

    s.adopted[0].send(JSON.stringify({ kind: 'ai-chats', chats: [] }));
    expect(s.sent.at(-1).chats).toEqual([{ id: 'away:k:c1' }]);

    await session.receive({ kind: 'ai-open', chat: 'away:k:c1' });
    expect(s.sent.at(-1)).toMatchObject({ kind: 'ai-chat', chat: 'away:k:c1' });
    expect(heard).toEqual([]);
  });

  it('gives an unpaired phone nothing more of the other projects', async () => {
    const s = await setup();
    const { session } = await authed(s);
    await session.receive({ kind: 'phone-unpair' });
    const said = s.sent.length;

    await session.receive({ kind: 'ai-open', chat: 'away:k:c1' });
    s.adopted[0].send(JSON.stringify({ kind: 'ai-chats', chats: [] }));

    expect(s.sent).toHaveLength(said);
  });

  it('answers a refused message so the app can show it', async () => {
    const s = await setup();
    const { session } = await authed(s);
    await session.receive({ kind: 'files-find', query: 4, cid: 'm9' });

    expect(s.sent.at(-1)).toEqual({ kind: 'message-refused', of: 'files-find', cid: 'm9' });
  });

  it('hands a message to the editor once and acknowledges it every time it arrives', async () => {
    const s = await setup();
    const { session } = await authed(s);
    const heard: string[] = [];
    s.adopted[0].on('message', (data) => heard.push(String(data)));
    await session.receive({ kind: 'ai-send', text: 'hello', cid: 'm1' });
    await session.receive({ kind: 'ai-send', text: 'hello', cid: 'm1' });

    expect(heard).toHaveLength(1);
    expect(JSON.parse(heard[0])).toEqual({ kind: 'ai-send', text: 'hello', via: 'phone' });
    expect(s.sent.filter((m) => m.kind === 'phone-ack')).toEqual([
      { kind: 'phone-ack', cid: 'm1' },
      { kind: 'phone-ack', cid: 'm1' }
    ]);
  });

  it('does not deliver the same message again on a later connection', async () => {
    const s = await setup();
    const first = await authed(s);
    s.adopted[0].on('message', () => undefined);
    await first.session.receive({ kind: 'ai-send', text: 'hello', cid: 'm1' });
    const key = first.key;
    const second = s.session(SessionKind.Device, first.device.id);
    second.start();
    await second.receive({ kind: 'phone-proof', signature: key.sign(proofText(s.book.hostId, first.device.id, s.sent.at(-1).challenge)) });
    const heard: string[] = [];
    s.adopted[1].on('message', (data) => heard.push(String(data)));
    await second.receive({ kind: 'ai-send', text: 'hello', cid: 'm1' });

    expect(heard).toEqual([]);
  });

  it('forgets the phone when the phone asks to leave', async () => {
    const s = await setup();
    const { session, device } = await authed(s);
    await session.receive({ kind: 'phone-unpair' });

    expect(s.book.find(device.id)).toBeNull();
    expect(s.closed()).toBe(1);
  });

  it('refuses a message kind that is not on the phone list, and logs it', async () => {
    const s = await setup();
    const { session } = await authed(s);
    const heard: string[] = [];
    s.adopted[0].on('message', (data) => heard.push(String(data)));
    await session.receive({ kind: 'git-push', cid: 'g1' });
    await session.receive({ kind: 'ai-list' });

    expect(heard.map((text) => JSON.parse(text).kind)).toEqual(['ai-list']);
    expect(s.refused).toEqual(['git-push']);
  });

  it('refuses a setting the phone may not change, and logs it', async () => {
    const s = await setup();
    const { session } = await authed(s);
    const heard: string[] = [];
    s.adopted[0].on('message', (data) => heard.push(String(data)));
    await session.receive({ kind: 'setting', key: 'feegaInspect.aiPermissions', value: 'allow' });
    await session.receive({ kind: 'setting', key: 'feegaInspect.chatDetail', value: 'full' });

    expect(heard.map((text) => JSON.parse(text).key)).toEqual(['feegaInspect.chatDetail']);
    expect(s.refused).toEqual(['setting']);
  });

  it('sends the phone only the settings it may read', async () => {
    const s = await setup();
    await authed(s);
    s.adopted[0].send('{"kind":"settings","values":{"feegaInspect.chatDetail":"full","feegaInspect.aiPermissions":"allow"},"facts":{}}');

    expect(s.sent.at(-1)).toEqual({ kind: 'settings', values: { 'feegaInspect.chatDetail': 'full' } });
  });

  it('keeps editor-only kinds off the phone until the editor set is granted', async () => {
    const s = await setup();
    await authed(s);
    s.adopted[0].send('{"kind":"files-changed"}');
    s.adopted[0].send('{"kind":"ai-chats","chats":[]}');

    expect(s.sent.at(-1)).toMatchObject({ kind: 'ai-chats' });
    expect(s.sent.some((m) => m.kind === 'files-changed')).toBe(false);
  });

  it('gives a removed phone nothing', async () => {
    const s = await setup();
    const { session } = await authed(s);
    session.revoke();
    const before = s.sent.length;
    s.adopted[0].send('{"kind":"ai-chats","chats":[]}');

    expect(s.sent).toHaveLength(before);
  });

  it('answers a ping', async () => {
    const s = await setup();
    const { session } = await authed(s);
    await session.receive({ kind: 'phone-ping' });

    expect(s.sent.at(-1)).toEqual({ kind: 'phone-pong' });
  });

  it('is cut off at once when its phone is removed', async () => {
    const s = await setup();
    const { session, device } = await authed(s);
    const peerClosed: boolean[] = [];
    s.adopted[0].on('close', () => peerClosed.push(true));
    session.revoke();

    expect(s.sent.at(-1)).toEqual({ kind: 'phone-refused', reason: 'removed' });
    expect(s.closed()).toBe(1);
    expect(peerClosed).toEqual([true]);
    expect(session.deviceId).toBe(device.id);
  });

  it('sends the editor stream to the phone only after it is open', async () => {
    const s = await setup();
    await authed(s);
    s.adopted[0].send('{"kind":"ai-chats"}');

    expect(s.sent.at(-1)).toEqual({ kind: 'ai-chats' });
  });
});
