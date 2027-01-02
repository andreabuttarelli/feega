import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { FrameType, decodeFrame, encodeFrame, jsonFrame, jsonOf, textFrame, textOf, type Frame } from '../../../../packages/share-protocol/src/frame';
import { hostKeyPair, signText, type HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { clientFinish, clientStart, type Channel } from '../../../../packages/share-protocol/src/seal';
import { encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import { visitClaim, visitText } from '../../../../packages/share-protocol/src/visit-device';
import { openBook, type BookStorage } from '../phone/device-book';
import { Pairing } from '../phone/pairing';
import { Challenges, proofText } from '../phone/proof';
import { ATTACH_VERSION, AttachKind } from '../../../../packages/share-protocol/src/attach';
import { ToHost } from '../../messages';
import type { AwayPhone } from '../peer/away-lines';
import { shareClient } from './client';
import { ownDoor, type Door } from './door';
import { OwnerKind, OwnerReply, type OwnerAsk, type OwnerAnswer } from './owner-device';
import { PhoneGate } from './phone-gate';

const WAIT_MS = 3000;
const HOST = 'abcdefghij';
const ada = { userId: 'ada', name: 'Ada', role: 'editor' as const };
const eve = { userId: 'eve', name: 'Eve', role: 'editor' as const };
const CLOSE_POLICY = 1008;

const waitFor = async <T>(read: () => T | undefined | false, what: string): Promise<T> => {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    const value = read();
    if (value) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`timed out waiting for ${what}`);
};

const listen = (server: Server) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));

async function editorServer() {
  const server = createServer((_request, response) => response.writeHead(200).end('editor'));
  const wss = new WebSocketServer({ server });
  const heard: string[] = [];
  const sockets: WebSocket[] = [];
  wss.on('connection', (socket: WebSocket) => (sockets.push(socket), socket.on('message', (data) => heard.push(String(data)))));
  const port = await listen(server);

  return { url: `http://127.0.0.1:${port}/`, heard, say: (message: object) => sockets.forEach((socket) => socket.send(JSON.stringify(message))), close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

async function relayServer() {
  const frames: Frame[] = [];
  let host: WebSocket | null = null;
  const server = createServer();
  const wss = new WebSocketServer({ server });
  wss.on('connection', (socket: WebSocket, _request: IncomingMessage) => {
    host = socket;
    socket.on('message', (data: Buffer) => {
      const frame = decodeFrame(new Uint8Array(data));
      frame && frames.push(frame);
    });
  });
  const port = await listen(server);
  const send = (frame: Frame) => waitFor(() => host, 'host').then((socket) => socket?.send(encodeFrame(frame)));
  const next = (match: (frame: Frame) => boolean) => waitFor(() => {
    const at = frames.findIndex(match);

    return at >= 0 && frames.splice(at, 1)[0];
  }, 'a frame');

  return { url: `ws://127.0.0.1:${port}/host`, send, next, frames, close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

type Rig = Awaited<ReturnType<typeof rig>>;
type Claimer = (stamp?: number, deviceId?: string) => Promise<string>;

const memory = (): BookStorage => {
  let text: string | null = null;

  return { read: () => text, write: (next) => void (text = next) };
};

const away = {
  authorOf: () => undefined,
  hears: (text: string | null) => {
      const message = JSON.parse(text ?? 'null');

      return message?.kind === 'ai-chats' && message.chats ? JSON.stringify({ ...message, chats: [{ id: 'away:k:c1' }, ...message.chats] }) : text;
    },
  gone: () => undefined,
  says: (message: { kind?: unknown; chat?: unknown }, phone: { hear: (text: string) => void }) => message.chat === 'away:k:c1' && (phone.hear(JSON.stringify({ kind: 'ai-chat', chat: 'away:k:c1' })), true)
};

async function rig(grants: Record<string, { userId: string; grantId: string }>, elsewhere: typeof away | null = away, byAccount = () => false, allowPlain?: true, door?: Door) {
  const editor = await editorServer();
  const relay = await relayServer();
  const identity = await hostKeyPair();
  const book = await openBook(memory());
  const phones = new PhoneGate({ hostId: HOST, book, pairing: new Pairing(), challenges: new Challenges(), byAccount });
  const owner = async (ask: OwnerAsk): Promise<OwnerAnswer> => {
    const found = 'grant' in ask ? grants[ask.grant] : Object.values(grants).find((each) => each.userId === ask.userId);

    return found ? { reply: OwnerReply.Owner, userId: found.userId, ...('grant' in ask && { grantId: found.grantId }) } : { reply: OwnerReply.Refused };
  };
  const client = shareClient({ relayUrl: relay.url, hostToken: 'host-token', editorUrl: editor.url, visitorOrigin: 'https://abcdefghij.sessions.test', seal: { identity, hostId: HOST, allowPlain }, owner, phones, door, elsewhere: elsewhere ?? undefined });
  await client.ready;
  let streams = 2;

  const connect = async (visitor = ada) => {
    streams += 1;
    const id = streams;
    await relay.send(jsonFrame(id, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(visitor) }, protocols: [] }));
    const start = clientStart();
    await relay.send(textFrame(id, JSON.stringify({ kind: 'e2ee', ...start.hello })));
    const textOfNext = async () => textOf((await relay.next((f) => f.streamId === id && f.type === FrameType.WsText)).payload) ?? '';
    const welcome = JSON.parse(await textOfNext());
    const channel = (await clientFinish(identity.publicKey, HOST, start, welcome)) as Channel;
    const say = (message: object) => relay.send(textFrame(id, channel.sealText(JSON.stringify(message))));
    const hear = async () => JSON.parse(channel.openText(await textOfNext())!);
    const closed = () => relay.next((f) => f.streamId === id && f.type === FrameType.WsClose).then((frame) => jsonOf<{ code: number }>(frame)!);

    return { say, hear, closed, id };
  };

  const connectPlain = async () => {
    streams += 1;
    const id = streams;
    await relay.send(jsonFrame(id, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    const say = (message: object) => relay.send(textFrame(id, JSON.stringify(message)));
    const hear = async () => JSON.parse(textOf((await relay.next((f) => f.streamId === id && f.type === FrameType.WsText)).payload) ?? '');

    return { say, hear };
  };

  const connectRaw = async (visitor: typeof ada) => {
    streams += 1;
    const id = streams;
    await relay.send(jsonFrame(id, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(visitor) }, protocols: [] }));

    return { id, closed: () => relay.next((f) => f.streamId === id && f.type === FrameType.WsClose).then((frame) => jsonOf<{ code: number }>(frame)!) };
  };

  return { editor, relay, phones, client, connect, connectPlain, connectRaw, close: () => (client.close(), relay.close(), editor.close()) };
}

let rigs: Rig[] = [];
afterEach(() => rigs.splice(0).forEach((each) => each.close()));

const GRANTS = { 'grant-1': { userId: 'ada', grantId: 'g1' }, 'grant-2': { userId: 'ada', grantId: 'g2' }, 'grant-3': { userId: 'ada', grantId: 'g3' }, 'grant-eve': { userId: 'eve', grantId: 'ge' } };

async function started() {
  const opened = await rig(GRANTS);
  rigs.push(opened);

  return opened;
}

const sign = (keys: HostKeyPair, deviceId: string, challenge: string) => signText(keys.privateKey, proofText(HOST, deviceId, challenge));

async function enroll(opened: Rig, grant = 'grant-1') {
  const keys = await hostKeyPair();
  const seat = await opened.connect();
  await seat.say({ kind: OwnerKind.Enroll, grant, token: opened.phones.open(), name: 'iPhone', publicKey: keys.publicKey });
  const enrolled = await seat.hear();

  return { keys, seat, enrolled, deviceId: enrolled.deviceId as string };
}

async function reconnect(opened: Rig, keys: HostKeyPair, deviceId: string, grant: string) {
  const seat = await opened.connect();
  await seat.say({ kind: OwnerKind.Hello, grant, device: deviceId });
  const challenged = await seat.hear();
  challenged.kind === OwnerKind.Challenge && (await seat.say({ kind: OwnerKind.Proof, signature: await sign(keys, deviceId, challenged.challenge) }));

  return { seat, answer: challenged.kind === OwnerKind.Challenge ? await seat.hear() : challenged };
}

describe('a phone on the owner seat of a host that pairs phones', () => {
  it('enrolls with the code on screen and becomes an owner device', async () => {
    const opened = await started();

    const { enrolled, seat } = await enroll(opened);

    expect(enrolled).toMatchObject({ kind: OwnerKind.Enrolled, deviceId: expect.any(String) });
    expect(await seat.hear()).toEqual({ kind: OwnerKind.Ready });
    expect(opened.phones.devices()).toHaveLength(1);
  });

  it('does not use up the code when the account is not the owner', async () => {
    const opened = await started();
    const keys = await hostKeyPair();
    const token = opened.phones.open();
    const stranger = await opened.connect(eve);
    await stranger.say({ kind: OwnerKind.Enroll, grant: 'made-up', token, name: 'Spy', publicKey: keys.publicKey });

    expect(await stranger.hear()).toEqual({ kind: OwnerKind.Refused, reason: 'not-the-owner' });
    expect(opened.phones.devices()).toHaveLength(0);

    const owner = await opened.connect();
    await owner.say({ kind: OwnerKind.Enroll, grant: 'grant-1', token, name: 'iPhone', publicKey: (await hostKeyPair()).publicKey });
    expect((await owner.hear()).kind).toBe(OwnerKind.Enrolled);
  });

  it('refuses a seat that tries a grant of another account', async () => {
    const opened = await started();
    const seat = await opened.connect(ada);

    await seat.say({ kind: OwnerKind.Enroll, grant: 'grant-eve', token: opened.phones.open(), name: 'iPhone', publicKey: (await hostKeyPair()).publicKey });

    expect(await seat.hear()).toEqual({ kind: OwnerKind.Refused, reason: 'not-the-owner' });
  });

  it('refuses a second phone with the same code', async () => {
    const opened = await started();
    const keys = await hostKeyPair();
    const first = await opened.connect();
    const token = opened.phones.open();
    await first.say({ kind: OwnerKind.Enroll, grant: 'grant-1', token, name: 'iPhone', publicKey: keys.publicKey });
    await first.hear();

    const second = await opened.connect();
    await second.say({ kind: OwnerKind.Enroll, grant: 'grant-2', token, name: 'Other', publicKey: (await hostKeyPair()).publicKey });

    expect(await second.hear()).toEqual({ kind: OwnerKind.Refused, reason: 'bad-token' });
    expect(opened.phones.devices()).toHaveLength(1);
  });

  it('lets an enrolled phone back in with its key and a fresh grant', async () => {
    const opened = await started();
    const { keys, deviceId } = await enroll(opened);

    const { answer } = await reconnect(opened, keys, deviceId, 'grant-2');

    expect(answer).toEqual({ kind: OwnerKind.Ready });
  });

  it('asks for a device on every owner seat, so an account alone is not enough', async () => {
    const opened = await started();
    const seat = await opened.connect();

    await seat.say({ kind: OwnerKind.Hello, grant: 'grant-1' });

    expect(await seat.hear()).toEqual({ kind: OwnerKind.Refused, reason: 'device-required' });
  });

  it('refuses a device the computer does not know', async () => {
    const opened = await started();
    const seat = await opened.connect();

    await seat.say({ kind: OwnerKind.Hello, grant: 'grant-1', device: 'nobody' });

    expect(await seat.hear()).toEqual({ kind: OwnerKind.Refused, reason: 'unknown-device' });
  });

  it('refuses a good grant with the wrong key', async () => {
    const opened = await started();
    const { deviceId } = await enroll(opened);

    const { answer } = await reconnect(opened, await hostKeyPair(), deviceId, 'grant-2');

    expect(answer).toEqual({ kind: OwnerKind.Refused, reason: 'bad-proof' });
  });

  it('refuses the right key with a grant of another account', async () => {
    const opened = await started();
    const { keys, deviceId } = await enroll(opened);

    const { answer } = await reconnect(opened, keys, deviceId, 'grant-eve');

    expect(answer).toEqual({ kind: OwnerKind.Refused, reason: 'not-the-owner' });
  });

  it('refuses a grant used a second time', async () => {
    const opened = await started();
    const { keys, deviceId } = await enroll(opened, 'grant-1');

    const { answer } = await reconnect(opened, keys, deviceId, 'grant-1');

    expect(answer).toEqual({ kind: OwnerKind.Refused, reason: 'replayed' });
  });

  it('ends the live session of a phone the moment it is removed, and refuses its next try', async () => {
    const opened = await started();
    const { keys, deviceId } = await enroll(opened);
    const { seat, answer } = await reconnect(opened, keys, deviceId, 'grant-2');
    expect(answer).toEqual({ kind: OwnerKind.Ready });

    opened.phones.remove(deviceId);

    expect((await seat.closed()).code).toBe(CLOSE_POLICY);
    const retry = await reconnect(opened, keys, deviceId, 'grant-3');
    expect(retry.answer).toEqual({ kind: OwnerKind.Refused, reason: 'unknown-device' });
  });

  it('leaves the other phones of the account alone when one is removed', async () => {
    const opened = await started();
    const keep = await enroll(opened, 'grant-1');
    await keep.seat.hear();
    const gone = await enroll(opened, 'grant-2');

    opened.phones.remove(gone.deviceId);

    expect((await gone.seat.closed()).code).toBe(CLOSE_POLICY);
    expect(opened.relay.frames.some((frame) => frame.streamId === keep.seat.id && frame.type === FrameType.WsClose)).toBe(false);
  });

  it('forwards nothing from a seat that has not proved a device', async () => {
    const opened = await started();
    const seat = await opened.connect();

    await seat.say({ kind: 'ai-list' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(opened.editor.heard).toEqual([]);
  });

  it('gives a proven phone the chats of the other projects', async () => {
    const opened = await started();
    const { seat } = await enroll(opened);
    await seat.hear();

    opened.editor.say({ kind: 'ai-chats', chats: [] });
    expect(await seat.hear()).toEqual({ kind: 'ai-chats', chats: [{ id: 'away:k:c1' }] });

    await seat.say({ kind: 'ai-open', chat: 'away:k:c1' });
    expect(await seat.hear()).toEqual({ kind: 'ai-chat', chat: 'away:k:c1' });
    expect(opened.editor.heard).toEqual([]);
  });

  it('gives a team member nothing of the other projects', async () => {
    const opened = await started();
    const seat = await opened.connect(eve);

    await seat.say({ kind: 'ai-open', chat: 'away:k:c1' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    opened.editor.say({ kind: 'ai-chats', chats: [] });

    await expect(Promise.race([seat.hear(), new Promise((resolve) => setTimeout(() => resolve('nothing'), 100))])).resolves.not.toMatchObject({ chats: [{ id: 'away:k:c1' }] });
  });

  it('cuts a removed phone off the other projects', async () => {
    const opened = await started();
    const { seat, deviceId } = await enroll(opened);
    await seat.hear();

    opened.phones.remove(deviceId);
    await seat.closed();
    await seat.say({ kind: 'ai-open', chat: 'away:k:c1' });

    await expect(Promise.race([seat.hear(), new Promise((resolve) => setTimeout(() => resolve('nothing'), 100))])).resolves.toBe('nothing');
  });

  it('hears the editor on a host that serves no other project', async () => {
    const opened = await rig(GRANTS, null);
    rigs.push(opened);
    const { seat } = await enroll(opened);
    await seat.hear();

    opened.editor.say({ kind: 'ai-chats', chats: [{ id: 'c1' }] });

    expect(await seat.hear()).toMatchObject({ kind: 'ai-chats', chats: [{ id: 'c1' }] });
  });
});

describe('a phone that joins by account, without a code', () => {
  const joinedRig = async (byAccount = () => true) => {
    const opened = await rig(GRANTS, away, byAccount);
    rigs.push(opened);

    return opened;
  };

  const ask = async (opened: Rig, grant: string, over: { visitor?: typeof ada; publicKey?: string; token?: string } = {}) => {
    const seat = await opened.connect(over.visitor ?? ada);
    const publicKey = over.publicKey ?? (await hostKeyPair()).publicKey;
    await seat.say({ kind: OwnerKind.Enroll, grant, name: 'iPhone', publicKey, ...(over.token !== undefined && { token: over.token }) });

    return { seat, publicKey, answer: await seat.hear() };
  };

  it('is accepted on a grant of the owner', async () => {
    const opened = await joinedRig();

    const { seat, answer } = await ask(opened, 'grant-1');

    expect(answer).toMatchObject({ kind: OwnerKind.Enrolled });
    expect(await seat.hear()).toEqual({ kind: OwnerKind.Ready });
  });

  it('is refused for a guest, a teammate and another account', async () => {
    const opened = await joinedRig();
    const guest = { userId: 'guest:abc', name: 'G', role: 'viewer' as const };

    expect((await ask(opened, 'grant-1', { visitor: guest as never })).answer).toMatchObject({ kind: OwnerKind.Refused });
    expect((await ask(opened, 'grant-2', { visitor: eve })).answer).toEqual({ kind: OwnerKind.Refused, reason: 'not-the-owner' });
    expect((await ask(opened, 'grant-eve')).answer).toEqual({ kind: OwnerKind.Refused, reason: 'not-the-owner' });
    expect(opened.phones.devices()).toHaveLength(0);
  });

  it('is refused with a grant that expired or was never issued', async () => {
    const opened = await joinedRig();

    expect((await ask(opened, 'expired')).answer).toEqual({ kind: OwnerKind.Refused, reason: 'not-the-owner' });
    expect(opened.phones.devices()).toHaveLength(0);
  });

  it('is refused with a grant used before', async () => {
    const opened = await joinedRig();
    await ask(opened, 'grant-1');

    expect((await ask(opened, 'grant-1')).answer).toEqual({ kind: OwnerKind.Refused, reason: 'replayed' });
    expect(opened.phones.devices()).toHaveLength(1);
  });

  it('is refused on a link that is not sealed', async () => {
    const opened = await rig(GRANTS, away, () => true, true);
    rigs.push(opened);
    const seat = await opened.connectPlain();

    await seat.say({ kind: OwnerKind.Enroll, grant: 'grant-1', name: 'iPhone', publicKey: (await hostKeyPair()).publicKey });

    expect(await seat.hear()).toEqual({ kind: OwnerKind.Refused, reason: 'not-sealed' });
    expect(opened.phones.devices()).toHaveLength(0);
  });

  it('is refused when the switch is off', async () => {
    const opened = await joinedRig(() => false);

    expect((await ask(opened, 'grant-1')).answer).toEqual({ kind: OwnerKind.Refused, reason: 'device-required' });
    expect(opened.phones.devices()).toHaveLength(0);
  });

  it('never falls back to the account after a wrong code', async () => {
    const opened = await joinedRig();

    expect((await ask(opened, 'grant-1', { token: 'wrong' })).answer).toEqual({ kind: OwnerKind.Refused, reason: 'bad-token' });
    expect((await ask(opened, 'grant-2', { token: '' })).answer).toEqual({ kind: OwnerKind.Refused, reason: 'bad-token' });
    expect(opened.phones.devices()).toHaveLength(0);
  });

  it('keeps out a phone the person removed, until it scans a code', async () => {
    const opened = await joinedRig();
    const first = await ask(opened, 'grant-1');
    opened.phones.remove(first.answer.deviceId);

    expect((await ask(opened, 'grant-2', { publicKey: first.publicKey })).answer).toEqual({ kind: OwnerKind.Refused, reason: 'device-required' });

    const scanned = await ask(opened, 'grant-3', { publicKey: first.publicKey, token: opened.phones.open() });
    expect(scanned.answer).toMatchObject({ kind: OwnerKind.Enrolled });
  });

  it('tells the computer once, and not again for the same key', async () => {
    const opened = await joinedRig();
    const told: string[] = [];
    opened.phones.onJoined((device) => told.push(device.name));

    const first = await ask(opened, 'grant-1');
    await ask(opened, 'grant-2', { publicKey: first.publicKey });

    expect(told).toEqual(['iPhone']);
    expect(opened.phones.devices()).toHaveLength(1);
  });
});

describe('a link that Feega opened by itself', () => {
  const linked = async () => {
    const opened = await rig(GRANTS, away, () => true, undefined, ownDoor('ada'));
    rigs.push(opened);

    return opened;
  };

  const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
  const textsTo = (opened: Rig, id: number) => opened.relay.frames.filter((frame) => frame.streamId === id && frame.type === FrameType.WsText);
  const page = (userId: string) => jsonFrame(90, FrameType.ReqHead, { method: 'GET', path: '/', headers: { 'x-feega-visitor': encodeVisitor({ ...ada, userId }) } });
  const answered = (opened: Rig) => opened.relay.next((frame) => frame.streamId === 90);

  it('serves the page and the editor to a browser of the owner, with nothing clicked', async () => {
    const opened = await linked();

    const seat = await opened.connect();
    await settle();
    await seat.say({ kind: ToHost.Routes });
    await opened.relay.send(page('ada'));

    expect((await answered(opened)).type).toBe(FrameType.ResHead);
    await waitFor(() => opened.editor.heard.length, 'the message of the browser');
    expect(opened.editor.heard).toEqual([expect.stringContaining(ToHost.Routes)]);
  });

  it('still takes the phone of the owner', async () => {
    const opened = await linked();
    const seat = await opened.connect();

    await seat.say({ kind: OwnerKind.Enroll, grant: 'grant-1', name: 'iPhone', publicKey: (await hostKeyPair()).publicKey });
    expect(await seat.hear()).toMatchObject({ kind: OwnerKind.Enrolled });
    expect(await seat.hear()).toEqual({ kind: OwnerKind.Ready });

    opened.editor.say({ kind: 'ai-chats', chats: [] });
    expect(await seat.hear()).toMatchObject({ kind: 'ai-chats' });
  });

  it('still keeps out the phone the person removed', async () => {
    const opened = await linked();
    const publicKey = (await hostKeyPair()).publicKey;
    const join = async (grant: string) => {
      const seat = await opened.connect();
      await seat.say({ kind: OwnerKind.Enroll, grant, name: 'iPhone', publicKey });

      return (await seat.hear()) as { kind: string; deviceId: string };
    };
    opened.phones.remove((await join('grant-1')).deviceId);

    expect((await join('grant-2')).kind).toBe(OwnerKind.Refused);
  });

  it.each(['eve', 'guest:eve', ''])('keeps out the account %j', async (userId) => {
    const opened = await linked();
    const seat = await opened.connectRaw({ ...eve, userId });
    await opened.relay.send(page(userId));

    expect((await seat.closed()).code).toBeDefined();
    expect((await answered(opened)).type).toBe(FrameType.Error);
    expect(textsTo(opened, seat.id)).toHaveLength(0);
    expect(opened.editor.heard).toEqual([]);
  });
});

describe('a signed-in app that says which device it is', () => {
  const device = async () => {
    const opened = await rig(GRANTS, away, () => true);
    rigs.push(opened);
    const keys = await hostKeyPair();
    const { device: joined } = opened.phones.enroll({ token: opened.phones.open(), name: 'iPad', publicKey: keys.publicKey }) as { device: { id: string } };
    const claim = async (stamp = Date.now(), deviceId = joined.id) => visitClaim({ deviceId, stamp, signature: await signText(keys.privateKey, visitText(HOST, deviceId, stamp)) });

    return { opened, claim, id: joined.id };
  };

  const page = async (opened: Rig, claim: string | undefined) => {
    await opened.relay.send(jsonFrame(91, FrameType.ReqHead, { method: 'GET', path: '/', headers: { 'x-feega-visitor': encodeVisitor({ ...ada, device: claim }) } }));

    return (await opened.relay.next((frame) => frame.streamId === 91)).type;
  };

  it('is served while the computer knows it', async () => {
    const { opened, claim } = await device();

    expect(await page(opened, await claim())).toBe(FrameType.ResHead);
  });

  it.each([
    ['is empty', async () => ''],
    ['is unknown', (claim: Claimer) => claim(Date.now(), 'nobody')],
    ['is old', (claim: Claimer) => claim(Date.now() - 60 * 60_000)],
    ['is from the future', (claim: Claimer) => claim(Date.now() + 60 * 60_000)],
    ['carries another stamp', async (claim: Claimer) => (await claim()).replace(/\.\d+\./, '.1.')]
  ])('is refused when what it says %s', async (_, said) => {
    const { opened, claim } = await device();

    expect(await page(opened, await (said as (claim: Claimer) => Promise<string>)(claim))).toBe(FrameType.Error);
  });

  it('loses its open socket when removed, while a browser keeps its own', async () => {
    const { opened, claim, id } = await device();
    const app = await opened.connectRaw({ ...ada, device: await claim() } as typeof ada);
    const browser = await opened.connectRaw(ada);
    await new Promise((resolve) => setTimeout(resolve, 100));

    opened.phones.remove(id);

    expect((await app.closed()).code).toBeDefined();
    expect(opened.relay.frames.filter((frame) => frame.streamId === browser.id && frame.type === FrameType.WsClose)).toEqual([]);
  });
});

describe('a phone the computer lets go of', () => {
  it('is forgotten by the other projects when the link closes, also mid attach', async () => {
    const gone: string[] = [];
    const opened = await rig(GRANTS, { ...away, gone: (phone?: { id: string }) => void gone.push(phone!.id) } as never);
    rigs.push(opened);
    const { seat } = await enroll(opened);
    expect(await seat.hear()).toEqual({ kind: OwnerKind.Ready });
    await seat.say({ kind: AttachKind.Hello, version: ATTACH_VERSION });
    expect(await seat.hear()).toMatchObject({ kind: AttachKind.Ready });
    await seat.say({ kind: 'ai-open', chat: 'away:k:c1' });
    expect(await seat.hear()).toMatchObject({ kind: 'ai-chat' });

    opened.client.close();

    expect(gone).toHaveLength(1);
  });
});

describe('whether a phone joined by account is still paired', () => {
  const linked = async () => {
    const held: AwayPhone[] = [];
    const elsewhere = { ...away, says: (_message: unknown, phone: AwayPhone) => (held.push(phone), true) };
    const opened = await rig(GRANTS, elsewhere as never, () => true);
    rigs.push(opened);
    const seat = await opened.connect();
    await seat.say({ kind: OwnerKind.Enroll, grant: 'grant-1', name: 'iPhone', publicKey: (await hostKeyPair()).publicKey });
    const { deviceId } = await seat.hear();
    expect(await seat.hear()).toEqual({ kind: OwnerKind.Ready });
    await seat.say({ kind: 'ai-open', chat: 'away:k:c1' });
    await waitFor(() => held[0], 'the phone elsewhere');

    return { opened, phone: held[0], deviceId: deviceId as string };
  };

  it('is, while linked, and asks its own list again', async () => {
    const { opened, phone } = await linked();

    phone.relist();

    expect(phone.paired()).toBe(true);
    await waitFor(() => opened.editor.heard.some((text) => text.includes(ToHost.AiList)), 'the list question');
  });

  it('is not at once after Remove', async () => {
    const { opened, phone, deviceId } = await linked();

    opened.phones.remove(deviceId);

    expect(phone.paired()).toBe(false);
  });

  it('is not at once when the computer closes the link', async () => {
    const { opened, phone } = await linked();

    opened.client.close();

    expect(phone.paired()).toBe(false);
  });
});
