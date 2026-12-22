import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { ATTACH_VERSION, AttachClient, AttachKind, Outcome, Refusal, Resume, VERSIONS_BEHIND, type Ready, type Refused } from '../../../../packages/share-protocol/src/attach';
import { FrameType, decodeFrame, encodeFrame, jsonFrame, textFrame, textOf, type Frame } from '../../../../packages/share-protocol/src/frame';
import { encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import { ToHost } from '../../messages';
import { shareClient, type ShareClient } from './client';

const WAIT_MS = 3000;
const SETTLE_MS = 150;
const ada = { userId: 'ada', name: 'Ada', role: 'editor' as const };
const vera = { userId: 'vera', name: 'Vera', role: 'viewer' as const };
const VISITOR_ORIGIN = 'https://abcdefghij.sessions.test';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async <T>(read: () => T | undefined | false, what = 'condition'): Promise<T> => {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    const value = read();
    if (value) {
      return value;
    }
    await pause(10);
  }
  throw new Error(`timed out waiting for ${what}`);
};

const listen = (server: Server) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));

type Local = { socket: WebSocket; heard: string[] };

async function localEditor() {
  const sockets: Local[] = [];
  const server = createServer((_request, response) => response.end('editor'));
  const wss = new WebSocketServer({ server });
  wss.on('connection', (socket) => {
    const entry = { socket, heard: [] as string[] };
    sockets.push(entry);
    socket.on('message', (data) => entry.heard.push(String(data)));
  });
  const port = await listen(server);
  const open = () => sockets.filter((entry) => entry.socket.readyState === 1);

  return { url: `http://127.0.0.1:${port}/`, sockets, open, push: (message: object) => open().forEach((entry) => entry.socket.send(JSON.stringify(message))), close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

async function fakeRelay() {
  const frames: Frame[] = [];
  let host: WebSocket | null = null;
  const server = createServer();
  const wss = new WebSocketServer({ server, verifyClient: (_info: { req: IncomingMessage }) => true });
  wss.on('connection', (socket) => {
    host = socket;
    socket.on('message', (data: Buffer) => {
      const frame = decodeFrame(new Uint8Array(data));
      frame && frames.push(frame);
    });
  });
  const port = await listen(server);
  const send = (frame: Frame) => waitFor(() => host, 'host connection').then((socket) => socket.send(encodeFrame(frame)));
  const next = (match: (frame: Frame) => boolean) =>
    waitFor(() => {
      const at = frames.findIndex(match);

      return at >= 0 && frames.splice(at, 1)[0];
    }, 'a frame');

  return { url: `ws://127.0.0.1:${port}/host`, frames, send, next, drop: () => host?.close(1001), close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

type Relay = Awaited<ReturnType<typeof fakeRelay>>;

let cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).reverse().forEach((fn) => fn()));

async function rig(limits?: { windowMs: number; maxBytes: number }) {
  const editor = await localEditor();
  const relay = await fakeRelay();
  const client: ShareClient = shareClient({ relayUrl: relay.url, hostToken: 'host-token', editorUrl: editor.url, visitorOrigin: VISITOR_ORIGIN, sleep: () => pause(20), attach: limits && { limits } });
  cleanup.push(() => (client.close(), relay.close(), editor.close()));
  await client.ready;

  return { editor, relay, client };
}

type Person = typeof ada | typeof vera;

class Visitor {
  readonly app = new AttachClient();
  readonly delivered: object[] = [];
  readonly replies: object[] = [];
  outcome: Outcome | null = null;

  constructor(
    private relay: Relay,
    private stream: number,
    private person: Person = ada
  ) {}

  async open(): Promise<void> {
    await this.relay.send(jsonFrame(this.stream, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(this.person) }, protocols: [] }));
  }

  async say(message: object): Promise<void> {
    await this.relay.send(textFrame(this.stream, JSON.stringify(message)));
  }

  async attach(version?: number): Promise<void> {
    const hello = version === undefined ? this.app.hello() : { ...this.app.hello(), version };
    await this.say(hello);
  }

  async hear(count: number): Promise<void> {
    for (let heard = 0; heard < count; heard += 1) {
      const frame = await this.relay.next((candidate) => candidate.streamId === this.stream && candidate.type === FrameType.WsText);
      const message = JSON.parse(textOf(frame.payload)!) as { kind: string };
      this.react(message, textOf(frame.payload)!);
    }
  }

  async hearUntil(done: () => boolean): Promise<void> {
    while (!done()) {
      await this.hear(1);
    }
  }

  async leave(): Promise<void> {
    await this.relay.send(jsonFrame(this.stream, FrameType.WsClose, { code: 1001, reason: '' }));
  }

  private react(message: { kind: string }, raw: string): void {
    this.replies.push(message);
    if (message.kind === AttachKind.Ready) {
      this.outcome = this.app.ready(message as unknown as Ready).outcome;

      return;
    }

    if (message.kind === AttachKind.Refused) {
      this.outcome = this.app.refused(message as unknown as Refused).outcome;

      return;
    }

    const { deliver } = this.app.heard(raw);
    deliver !== null && this.delivered.push(JSON.parse(deliver));
  }
}

const status = (text: string) => ({ kind: 'status', text });
const texts = (visitor: Visitor) => visitor.delivered.filter((message) => (message as { kind: string }).kind === 'status').map((message) => (message as { text: string }).text);

describe('a client that attaches to the share client', () => {
  it('answers the hello with a session and numbers what the editor says from then on', async () => {
    const { editor, relay } = await rig();
    const visitor = new Visitor(relay, 3);
    await visitor.open();
    await visitor.attach();
    await visitor.hear(1);

    expect(visitor.outcome).toBe(Outcome.Fresh);

    editor.push(status('one'));
    editor.push(status('two'));
    await visitor.hear(2);

    expect(texts(visitor)).toEqual(['one', 'two']);
    expect(visitor.app.hello()).toMatchObject({ seq: 2 });
  });

  it('keeps the editor socket and the log when the client leaves, and gives back what it missed in order, once', async () => {
    const { editor, relay } = await rig();
    const first = new Visitor(relay, 3);
    await first.open();
    await first.attach();
    await first.hear(1);
    editor.push(status('seen'));
    await first.hear(1);
    await first.leave();
    await waitFor(() => editor.open().length === 1 && true, 'the editor socket to stay');
    editor.push(status('missed one'));
    editor.push(status('missed two'));

    const second = new Visitor(relay, 5);
    Object.assign(second, { app: first.app });
    await second.open();
    await second.attach();
    await second.hear(3);

    expect(second.outcome).toBe(Outcome.Resumed);
    expect(texts(first)).toEqual(['seen']);
    expect(texts(second)).toEqual(['missed one', 'missed two']);
    await pause(SETTLE_MS);
    expect(editor.open()).toHaveLength(1);
  });

  it('sends a snapshot when the log no longer covers the gap, and the editor of the new session is fresh', async () => {
    const { editor, relay } = await rig({ windowMs: 600_000, maxBytes: 200 });
    const first = new Visitor(relay, 3);
    await first.open();
    await first.attach();
    await first.hear(1);
    await first.leave();
    for (let at = 0; at < 10; at += 1) {
      editor.push(status('x'.repeat(100)));
    }
    await pause(SETTLE_MS);

    const second = new Visitor(relay, 5);
    Object.assign(second, { app: first.app });
    await second.open();
    await second.attach();
    await second.hear(1);

    expect(second.outcome).toBe(Outcome.Rebuild);
    expect(second.app.hello()).toMatchObject({ seq: 0 });
    await waitFor(() => editor.open().length === 1 && true, 'only the new editor socket to remain');
  });

  it('takes over a session the host still thinks is attached, when the old connection was cut without a word', async () => {
    const { editor, relay } = await rig();
    const first = new Visitor(relay, 3);
    await first.open();
    await first.attach();
    await first.hear(1);

    const second = new Visitor(relay, 5);
    Object.assign(second, { app: first.app });
    await second.open();
    await second.attach();
    await second.hear(1);
    editor.push(status('after'));
    await second.hear(1);

    expect(second.outcome).toBe(Outcome.Resumed);
    expect(texts(second)).toEqual(['after']);
    await pause(SETTLE_MS);
    expect(texts(first)).toEqual([]);
  });

  it('keeps the session when the host loses its relay and finds it again', async () => {
    const { editor, relay } = await rig();
    const first = new Visitor(relay, 3);
    await first.open();
    await first.attach();
    await first.hear(1);
    relay.drop();
    await pause(100);
    editor.push(status('while away'));

    const second = new Visitor(relay, 5);
    Object.assign(second, { app: first.app });
    await second.open();
    await second.attach();
    await second.hear(2);

    expect(second.outcome).toBe(Outcome.Resumed);
    expect(texts(second)).toEqual(['while away']);
  });

  it('answers a client too new for it with a refusal that says to update the host', async () => {
    const { relay } = await rig();
    const visitor = new Visitor(relay, 3);
    await visitor.open();
    await visitor.attach(ATTACH_VERSION + VERSIONS_BEHIND + 1);
    await visitor.hear(1);

    expect(visitor.replies).toEqual([{ kind: AttachKind.Refused, reason: Refusal.UpdateHost, version: ATTACH_VERSION }]);
  });

  it('does not number live presence, and says it again to a client that comes back', async () => {
    const { editor, relay } = await rig();
    const first = new Visitor(relay, 3);
    await first.open();
    await first.attach();
    await first.hear(1);
    await first.leave();
    editor.push({ kind: 'peers', peers: [{ userId: 'bob', name: 'Bob', role: 'editor', selection: 'a.tsx:1:1' }] });
    editor.push({ kind: 'peers', peers: [{ userId: 'bob', name: 'Bob', role: 'editor', selection: 'b.tsx:2:2' }] });
    editor.push(status('kept'));
    await pause(SETTLE_MS);

    const second = new Visitor(relay, 5);
    Object.assign(second, { app: first.app });
    await second.open();
    await second.attach();
    await second.hear(3);

    const peers = second.replies.filter((message) => (message as { kind: string }).kind === 'peers');
    expect(peers).toHaveLength(1);
    expect(JSON.stringify(peers[0])).toContain('b.tsx:2:2');
    expect(texts(second)).toEqual(['kept']);
  });
});

describe('what belongs to a client and what belongs to the host', () => {
  it('forgets the selection, cursor and view of a client that left, and keeps the host log', async () => {
    const presence: unknown[] = [];
    const editor = await localEditor();
    const relay = await fakeRelay();
    const client = shareClient({ relayUrl: relay.url, hostToken: 'host-token', editorUrl: editor.url, visitorOrigin: VISITOR_ORIGIN, sleep: () => pause(20), onPresence: (visitors) => presence.push(visitors) });
    cleanup.push(() => (client.close(), relay.close(), editor.close()));
    await client.ready;
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada }] }));
    const visitor = new Visitor(relay, 3);
    await visitor.open();
    await visitor.attach();
    await visitor.hear(1);
    await visitor.say({ kind: ToHost.Selected, at: { file: 'a.tsx', line: 1, col: 1 } });
    await visitor.say({ kind: ToHost.Cursor, at: { x: 1, y: 2 } });
    await waitFor(() => client.visitors().some((peer) => peer.selection && peer.cursor), 'the signals');

    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [] }));
    await visitor.leave();

    await waitFor(() => client.visitors().length === 0 && true, 'the visitor to be gone');
    expect(editor.open()).toHaveLength(1);
    editor.push(status('host-wide'));
    const back = new Visitor(relay, 5);
    Object.assign(back, { app: visitor.app });
    await back.open();
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada }] }));
    await back.attach();
    await back.hear(2);

    expect(back.outcome).toBe(Outcome.Resumed);
    expect(texts(back)).toEqual(['host-wide']);
    expect(client.visitors()[0]).not.toHaveProperty('selection');
    expect(client.visitors()[0]).not.toHaveProperty('cursor');
  });
});

describe('several clients at once, each with the role of its member', () => {
  it('lets an editor edit and refuses a viewer, on the host', async () => {
    const { editor, relay } = await rig();
    const writer = new Visitor(relay, 3, ada);
    const reader = new Visitor(relay, 5, vera);
    await writer.open();
    await reader.open();
    await writer.attach();
    await reader.attach();
    await writer.hear(1);
    await reader.hear(1);
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [ada, vera] }));

    const edit = { kind: ToHost.Edit, ask: { at: 'a.tsx:1:1' } };
    await writer.say(edit);
    await reader.say(edit);
    await reader.hear(1);

    expect(reader.replies.at(-1)).toMatchObject({ kind: 'edited', ok: false, reason: 'viewers cannot edit' });
    await waitFor(() => editor.sockets.some((entry) => entry.heard.some((line) => line.includes(ToHost.Edit))), 'the editor to hear the edit');
    const heard = editor.sockets.flatMap((entry) => entry.heard).filter((line) => line.includes(`"${ToHost.Edit}"`));
    expect(heard).toHaveLength(1);
    expect(heard[0]).toContain('"userId":"ada"');
  });

  it('refuses a viewer who asks to run an agent, with a reason, and the editor never hears it', async () => {
    const { editor, relay } = await rig();
    const reader = new Visitor(relay, 5, vera);
    await reader.open();
    await reader.attach();
    await reader.hear(1);

    await reader.say({ kind: ToHost.AiSend, text: 'delete everything', context: null, images: [] });
    await reader.hear(1);

    expect(reader.replies.at(-1)).toMatchObject({ kind: 'edited', ok: false, reason: 'viewers cannot run agents' });
    expect(editor.sockets.flatMap((entry) => entry.heard).some((line) => line.includes(ToHost.AiSend))).toBe(false);
  });

  it('gives each client its own session and numbers, and both see the same host event', async () => {
    const { editor, relay } = await rig();
    const one = new Visitor(relay, 3, ada);
    const two = new Visitor(relay, 5, vera);
    await one.open();
    await two.open();
    await one.attach();
    await two.attach();
    await one.hear(1);
    await two.hear(1);

    editor.push(status('both'));
    await one.hear(1);
    await two.hear(1);

    expect(texts(one)).toEqual(['both']);
    expect(texts(two)).toEqual(['both']);
    expect((one.replies[0] as Ready).session).not.toBe((two.replies[0] as Ready).session);
  });

  it('never gives the session of one member to another', async () => {
    const { editor, relay } = await rig();
    const owner = new Visitor(relay, 3, ada);
    await owner.open();
    await owner.attach();
    await owner.hear(1);
    await owner.leave();
    editor.push(status('private to ada'));

    const thief = new Visitor(relay, 5, vera);
    Object.assign(thief.app, { session: (owner.replies[0] as Ready).session });
    await thief.open();
    await thief.attach();
    await thief.hear(1);

    expect(thief.outcome).toBe(Outcome.Rebuild);
    expect(JSON.stringify(thief.replies)).not.toContain('private to ada');
  });
});
