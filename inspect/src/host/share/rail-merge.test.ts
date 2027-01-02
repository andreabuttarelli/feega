import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { FrameType, decodeFrame, encodeFrame, jsonFrame, textFrame, textOf, type Frame } from '../../../../packages/share-protocol/src/frame';
import { hostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { clientFinish, clientStart, type Channel } from '../../../../packages/share-protocol/src/seal';
import { encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import { RAIL_MERGE, syncedOf, type SyncedRail } from '../../webview/rail-sync';
import { railIn, railLine } from '../peer/desk-lines';
import { shareClient } from './client';
import { OwnerKind, OwnerReply, type OwnerAsk, type OwnerAnswer } from './owner-device';

const HOST = 'abcdefghij';
const WAIT_MS = 3000;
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

  return { url: `ws://127.0.0.1:${port}/host`, send, next, close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

let closers: (() => unknown)[] = [];
afterEach(() => void closers.splice(0).forEach((close) => close()));

const synced: SyncedRail = { groups: [{ id: 'g1', name: 'Work', chats: ['c1', 'c2'], at: 10 }], pins: [{ id: 'c1', at: 10, order: 0 }] };

async function rig() {
  const editor = await editorServer();
  const relay = await relayServer();
  const identity = await hostKeyPair();
  const rail = vi.fn();
  const owner = async (ask: OwnerAsk): Promise<OwnerAnswer> => ('grant' in ask && ask.grant === 'grant-1' ? { reply: OwnerReply.Owner, userId: ada.userId, grantId: 'g1' } : { reply: OwnerReply.Refused });
  const client = shareClient({ relayUrl: relay.url, hostToken: 'host-token', editorUrl: editor.url, visitorOrigin: 'https://abcdefghij.sessions.test', seal: { identity, hostId: HOST }, owner, rail });
  await client.ready;
  closers.push(() => (client.close(), relay.close(), editor.close()));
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

    return { say, hear, id };
  };

  return { editor, relay, rail, connect };
}

describe('a rail merge from another computer', () => {
  it('passes a vetted rail from the owner to the desktop line and never to the editor', async () => {
    const opened = await rig();
    const seat = await opened.connect();
    await seat.say({ kind: OwnerKind.Hello, grant: 'grant-1' });
    expect(await seat.hear()).toEqual({ kind: OwnerKind.Ready });

    await seat.say({ kind: RAIL_MERGE, synced });

    await waitFor(() => opened.rail.mock.calls.length > 0 ? true : undefined, 'the rail');
    expect(opened.rail).toHaveBeenCalledWith(synced);
    expect(opened.editor.heard).toEqual([]);
  });

  it('drops a malformed rail without reaching the desktop', async () => {
    const opened = await rig();
    const seat = await opened.connect();
    await seat.say({ kind: OwnerKind.Hello, grant: 'grant-1' });
    await seat.hear();

    await seat.say({ kind: RAIL_MERGE, synced: { groups: 'bad', pins: [] } });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(opened.rail).not.toHaveBeenCalled();
    expect(opened.editor.heard).toEqual([]);
  });

  it('ignores a rail merge from a visitor that is not the owner', async () => {
    const opened = await rig();
    const seat = await opened.connect(eve);

    await seat.say({ kind: RAIL_MERGE, synced });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(opened.rail).not.toHaveBeenCalled();
    expect(opened.editor.heard).toEqual([]);
  });

  it('rounds the rail line and refuses a broken one', () => {
    expect(railIn(railLine(synced))).toEqual(synced);
    expect(railIn('feega-rail nope')).toBeNull();
    expect(railIn('feega-rail {"groups":[],"pins":[{"id":"p","at":1,"order":-1}]}')).toBeNull();
    expect(syncedOf(synced)).toEqual(synced);
  });
});
