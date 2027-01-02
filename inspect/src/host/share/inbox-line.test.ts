import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { FrameType, decodeFrame, encodeFrame, jsonFrame, textFrame, textOf, type Frame } from '../../../../packages/share-protocol/src/frame';
import { hostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { clientFinish, clientStart, type Channel } from '../../../../packages/share-protocol/src/seal';
import { encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import { InboxAct } from '../../webview/inbox-item';
import { inboxAskIn, inboxAskLine, inboxIn, inboxLine } from '../peer/desk-lines';
import { ShareKind, type InboxRows } from '../peer/inbox-share';
import { openBook } from '../phone/device-book';
import { Pairing } from '../phone/pairing';
import { Challenges } from '../phone/proof';
import { shareClient } from './client';
import { OwnerKind, OwnerReply, type OwnerAsk, type OwnerAnswer } from './owner-device';
import { PhoneGate } from './phone-gate';

const HOST = 'abcdefghij';
const WAIT_MS = 3000;
const QUIET_MS = 30;
const ada = { userId: 'ada', name: 'Ada', role: 'editor' as const };
const eve = { userId: 'eve', name: 'Eve', role: 'editor' as const };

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

const listen = (server: ReturnType<typeof createServer>) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));

async function editorServer() {
  const server = createServer((_request, response) => response.writeHead(200).end('editor'));
  const wss = new WebSocketServer({ server });
  const heard: string[] = [];
  wss.on('connection', (socket: WebSocket) => socket.on('message', (data) => heard.push(String(data))));
  const port = await listen(server);

  return { url: `http://127.0.0.1:${port}/`, heard, close: () => (wss.close(), server.closeAllConnections(), server.close()) };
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
  const next = (match: (frame: Frame) => boolean) =>
    waitFor(() => {
      const at = frames.findIndex(match);

      return at >= 0 && frames.splice(at, 1)[0];
    }, 'a frame');

  return { url: `ws://127.0.0.1:${port}/host`, send, next, frames, close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

let closers: (() => unknown)[] = [];
afterEach(() => void closers.splice(0).forEach((close) => close()));

const item = { id: 'note:1', agent: 'Designer', chat: 'c1', title: 'Pick a headline', body: 'Two are ready.', yes: 'Use it', answers: [], sure: false, undoes: [], at: 1, seen: false, later: false, busy: false, failure: null, replies: 0, tries: 0 };
const rows = (title = item.title): InboxRows => ({ kind: ShareKind.Rows, projects: [{ key: 'site', name: 'Site', inbox: [{ ...item, title }] }], taken: [], unsent: 0 });
const ask = { kind: ShareKind.Ask as const, rid: 'r1', project: 'site', ask: { act: InboxAct.Yes, id: 'note:1' } };
const quiet = () => new Promise((resolve) => setTimeout(resolve, QUIET_MS));

async function rig(first: InboxRows | null = rows()) {
  const editor = await editorServer();
  const relay = await relayServer();
  const identity = await hostKeyPair();
  let text: string | null = null;
  const book = await openBook({ read: () => text, write: (next) => void (text = next) });
  const phones = new PhoneGate({ hostId: HOST, book, pairing: new Pairing(), challenges: new Challenges() });
  const owner = async (one: OwnerAsk): Promise<OwnerAnswer> => ('grant' in one && one.grant.startsWith('grant-') ? { reply: OwnerReply.Owner, userId: ada.userId, grantId: one.grant } : { reply: OwnerReply.Refused });
  const take = vi.fn();
  const listeners = new Set<() => void>();
  let now = first;
  const inbox = { now: () => now, changed: (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener)), take };
  const client = shareClient({ relayUrl: relay.url, hostToken: 'host-token', editorUrl: editor.url, visitorOrigin: 'https://abcdefghij.sessions.test', seal: { identity, hostId: HOST }, owner, phones, inbox });
  await client.ready;
  closers.push(() => (client.close(), relay.close(), editor.close()));
  let streams = 2;

  const connect = async (visitor: { userId: string; name: string; role: 'editor' | 'viewer' } = ada) => {
    streams += 1;
    const id = streams;
    await relay.send(jsonFrame(id, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(visitor) }, protocols: [] }));
    const start = clientStart();
    await relay.send(textFrame(id, JSON.stringify({ kind: 'e2ee', ...start.hello })));
    const textOfNext = async () => textOf((await relay.next((f) => f.streamId === id && f.type === FrameType.WsText)).payload) ?? '';
    const channel = (await clientFinish(identity.publicKey, HOST, start, JSON.parse(await textOfNext()))) as Channel;
    const say = (message: object) => relay.send(textFrame(id, channel.sealText(JSON.stringify(message))));
    const hear = async () => JSON.parse(channel.openText(await textOfNext())!);
    const silent = () => !relay.frames.some((frame) => frame.streamId === id && frame.type === FrameType.WsText);

    return { say, hear, silent };
  };

  const proven = async () => {
    const seat = await connect();
    await seat.say({ kind: OwnerKind.Enroll, grant: `grant-${streams}`, token: phones.open(), name: 'Studio', publicKey: (await hostKeyPair()).publicKey });
    const { deviceId } = await seat.hear();
    expect(await seat.hear()).toEqual({ kind: OwnerKind.Ready });

    return { ...seat, deviceId: deviceId as string };
  };
  const publish = (next: InboxRows) => {
    now = next;
    listeners.forEach((listener) => listener());
  };

  return { editor, phones, take, publish, connect, proven, listeners, client };
}

describe('the Inbox of this computer on the line to another', () => {
  it('goes to a proven computer that asks for it, and again on every change', async () => {
    const opened = await rig();
    const seat = await opened.proven();

    await seat.say({ kind: ShareKind.Watch });
    expect(await seat.hear()).toEqual(rows());

    opened.publish(rows('Pick a colour'));
    expect(await seat.hear()).toEqual(rows('Pick a colour'));
    expect(opened.editor.heard).toEqual([]);
  });

  it('stays away from a proven phone that did not ask', async () => {
    const opened = await rig();
    const seat = await opened.proven();

    opened.publish(rows('Pick a colour'));
    await quiet();

    expect(seat.silent()).toBe(true);
  });

  it('takes an answer from a proven computer', async () => {
    const opened = await rig();
    const seat = await opened.proven();

    await seat.say(ask);

    await waitFor(() => opened.take.mock.calls.length > 0, 'the answer');
    expect(opened.take).toHaveBeenCalledWith(ask);
    expect(opened.editor.heard).toEqual([]);
  });

  it('takes no answer it cannot read, and none while no desktop app is there', async () => {
    const opened = await rig(null);
    const seat = await opened.proven();
    await seat.say(ask);
    await quiet();
    opened.publish(rows());
    await seat.say({ ...ask, ask: { act: 'format', id: 'note:1' } });
    await quiet();

    expect(opened.take).not.toHaveBeenCalled();
  });

  it.each([
    ['a guest', { userId: 'guest-1', name: 'Guest', role: 'editor' as const }],
    ['a viewer', { userId: 'vic', name: 'Vic', role: 'viewer' as const }],
    ['a teammate', eve],
    ['the account with no proven device', ada]
  ])('gives %s nothing and takes nothing from them', async (_who, visitor) => {
    const opened = await rig();
    const seat = await opened.connect(visitor);

    await seat.say({ kind: ShareKind.Watch });
    await seat.say(ask);
    opened.publish(rows('Pick a colour'));
    await quiet();

    expect(seat.silent()).toBe(true);
    expect(opened.take).not.toHaveBeenCalled();
    expect(opened.editor.heard).toEqual([]);
  });

  it('stops for a computer removed while it is connected', async () => {
    const opened = await rig();
    const seat = await opened.proven();
    await seat.say({ kind: ShareKind.Watch });
    await seat.hear();

    opened.phones.remove(seat.deviceId);
    opened.publish(rows('Pick a colour'));
    await seat.say(ask);
    await quiet();

    expect(seat.silent()).toBe(true);
    expect(opened.take).not.toHaveBeenCalled();
  });

  it('lets go of the desktop line when the share closes', async () => {
    const opened = await rig();
    opened.client.close();

    expect(opened.listeners.size).toBe(0);
  });

  it('crosses the desktop line whole, and a broken line is nothing', () => {
    expect(inboxIn(inboxLine(rows()).trimEnd())).toEqual(rows());
    expect(inboxAskIn(inboxAskLine(ask))).toEqual(ask);
    expect(inboxIn('feega-inbox nope')).toBeNull();
    expect(inboxAskIn('feega-inbox-ask {"kind":"inbox-ask"}')).toBeNull();
  });
});
