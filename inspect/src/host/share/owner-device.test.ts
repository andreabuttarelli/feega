import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { FrameType, decodeFrame, encodeFrame, jsonFrame, jsonOf, textFrame, textOf, type Frame, type VisitorInfo, type WsClose } from '../../../../packages/share-protocol/src/frame';
import { hostKeyPair, type HostKeyPair } from '../../../../packages/share-protocol/src/host-proof';
import { clientFinish, clientStart, type Channel } from '../../../../packages/share-protocol/src/seal';
import { encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import { SOCKET_PATH } from '../../messages';
import { shareClient } from './client';
import { CLOSE_POLICY, OwnerKind, OwnerRefusal, OwnerReply, type OwnerAnswer, type OwnerAsk, type OwnerCheck } from './owner-device';

const WAIT_MS = 3000;
const SETTLE_MS = 150;
const HOST_ID = 'abcdefghij';
const ORIGIN = 'https://abcdefghij.sessions.test';

const ada: VisitorInfo = { userId: 'ada', name: 'Ada', role: 'editor' };
const vera: VisitorInfo = { userId: 'vera', name: 'Vera', role: 'viewer' };
const guest: VisitorInfo = { userId: 'guest:g1', name: 'Guest', role: 'viewer', guest: true };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async <T>(read: () => T | undefined | false, what: string): Promise<T> => {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    const value = read();
    if (value) {
      return value;
    }
    await sleep(10);
  }
  throw new Error(`timed out waiting for ${what}`);
};

const listen = (server: Server) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));

async function localEditor() {
  const sockets: { socket: WebSocket; heard: string[] }[] = [];
  const server = createServer((_request, response) => response.end('editor'));
  const wss = new WebSocketServer({ server, path: SOCKET_PATH });
  wss.on('connection', (socket) => {
    const entry = { socket, heard: [] as string[] };
    sockets.push(entry);
    socket.on('message', (data) => entry.heard.push(String(data)));
  });
  const port = await listen(server);

  return { url: `http://127.0.0.1:${port}/`, sockets, say: (text: string) => sockets.forEach((entry) => entry.socket.send(text)), close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

async function fakeRelay() {
  const frames: Frame[] = [];
  let host: WebSocket | null = null;
  const server = createServer();
  const wss = new WebSocketServer({ server });
  wss.on('connection', (socket) => {
    host = socket;
    socket.on('message', (data: Buffer) => {
      const frame = decodeFrame(new Uint8Array(data));
      frame && frames.push(frame);
    });
  });
  const port = await listen(server);

  return {
    url: `ws://127.0.0.1:${port}/host`,
    frames,
    send: (frame: Frame) => waitFor(() => host, 'host connection').then((socket) => socket.send(encodeFrame(frame))),
    close: () => (wss.close(), server.closeAllConnections(), server.close())
  };
}

let cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).reverse().forEach((fn) => fn()));

type Rig = Awaited<ReturnType<typeof rig>>;

async function rig(options: { owner?: OwnerCheck; sealed?: boolean; recheckMs?: number } = {}) {
  const identity: HostKeyPair = await hostKeyPair();
  const editor = await localEditor();
  const relay = await fakeRelay();
  const sealed = options.sealed ?? true;
  const client = shareClient({ relayUrl: relay.url, hostToken: 'host-token', editorUrl: editor.url, visitorOrigin: ORIGIN, owner: options.owner, ownerRecheckMs: options.recheckMs, ...(sealed ? { seal: { identity, hostId: HOST_ID } } : {}), sleep: async () => undefined });
  cleanup.push(() => (client.close(), relay.close(), editor.close()));
  await client.ready;

  return { identity, editor, relay, client, sealed };
}

async function visitorOn(world: Rig, streamId: number, who: VisitorInfo) {
  const inbox: string[] = [];
  const closed: WsClose[] = [];
  let channel: Channel | null = null;
  const start = clientStart();

  let cursor = 0;
  const helloOf = (text: string): { kind?: string; eph?: string; sig?: string } => {
    try {
      return JSON.parse(text);
    } catch {
      return {};
    }
  };

  const pump = setInterval(() => {
    world.relay.frames.slice(cursor).forEach((frame) => {
      cursor += 1;
      if (frame.streamId !== streamId) {
        return;
      }
      if (frame.type === FrameType.WsClose) {
        closed.push(jsonOf<WsClose>(frame)!);
      }
      if (frame.type !== FrameType.WsText) {
        return;
      }

      const text = textOf(frame.payload)!;
      const welcome = helloOf(text);
      if (!channel && welcome.kind === 'e2ee') {
        void clientFinish(world.identity.publicKey, HOST_ID, start, { eph: welcome.eph!, sig: welcome.sig! }).then((opened) => (channel = opened));

        return;
      }

      inbox.push(channel ? (channel.openText(text) ?? '') : text);
    });
  }, 5);
  cleanup.push(() => clearInterval(pump));

  await world.relay.send(jsonFrame(streamId, FrameType.WsOpen, { path: SOCKET_PATH, headers: { 'x-feega-visitor': encodeVisitor(who) }, protocols: [] }));
  if (world.sealed) {
    await world.relay.send(textFrame(streamId, JSON.stringify({ kind: 'e2ee', ...start.hello })));
    await waitFor(() => channel, 'sealed channel');
  }

  const say = (message: object) => world.relay.send(textFrame(streamId, channel ? channel.sealText(JSON.stringify(message)) : JSON.stringify(message)));
  const kinds = () => inbox.map((text) => (JSON.parse(text) as { kind: string }).kind);

  return { say, inbox, kinds, closed };
}

const allowing = (userId: string, grantId = 'g-1'): OwnerCheck => async () => ({ reply: OwnerReply.Owner, userId, grantId });

const refusing: OwnerCheck = async () => ({ reply: OwnerReply.Refused });

const CHAT_SEND = { kind: 'ai-send', text: 'hi', chat: 'c1' };

const heardByEditor = (world: Rig) => world.editor.sockets.flatMap((entry) => entry.heard.map((text) => JSON.parse(text) as { kind: string; by?: unknown; cid?: string }));

describe('who may chat over the relay: only the owner device that the host verified itself', () => {
  describe('guests, teammates, editors and admins never see or send a chat, whatever they claim', () => {
    const ROLES: [string, VisitorInfo][] = [
      ['a guest of a sharing link', guest],
      ['a viewer teammate', vera],
      ['an editor teammate', ada],
      ['an org admin with editor rights', { userId: 'admin', name: 'Admin', role: 'editor' }]
    ];

    it.each(ROLES)('%s cannot send chat messages', async (_who, who) => {
      const world = await rig({ owner: refusing });
      const visitor = await visitorOn(world, 3, who);

      await visitor.say(CHAT_SEND);
      await visitor.say({ kind: 'ai-answer', id: 'p', optionId: 'allow', chat: 'c1' });
      await visitor.say({ kind: 'proposal-accept', id: 'x' });
      await visitor.say({ kind: 'ready' });
      await waitFor(() => heardByEditor(world).length > 0, 'the editor to hear the ready message');
      await sleep(SETTLE_MS);

      expect(heardByEditor(world).map((message) => message.kind)).toEqual(['ready']);
    });

    it.each(ROLES)('%s hears no chat from the editor', async (_who, who) => {
      const world = await rig({ owner: refusing });
      const visitor = await visitorOn(world, 3, who);
      await visitor.say({ kind: 'ready' });
      await waitFor(() => world.editor.sockets.length > 0, 'local editor socket');

      world.editor.say(JSON.stringify({ kind: 'ai-chats', chats: [{ id: 'c1', title: 'secret plan' }] }));
      world.editor.say(JSON.stringify({ kind: 'ai-event', chat: 'c1', event: { kind: 'text', text: 'secret plan' } }));
      world.editor.say(JSON.stringify({ kind: 'agent-runs', runs: [] }));
      await sleep(SETTLE_MS);

      expect(visitor.inbox.join('')).not.toContain('secret plan');
      expect(visitor.kinds()).not.toContain('ai-chats');
      expect(visitor.kinds()).not.toContain('ai-event');
      expect(visitor.kinds()).not.toContain('agent-runs');
    });

    it.each(ROLES)('%s claiming to be the owner with a role field gains nothing', async (_who, who) => {
      const world = await rig({ owner: refusing });
      const visitor = await visitorOn(world, 3, who);

      await visitor.say({ ...CHAT_SEND, role: 'owner', owner: true, by: { userId: 'owner' } });
      await visitor.say({ kind: 'ready' });
      await waitFor(() => heardByEditor(world).length > 0, 'the editor to hear the ready message');
      await sleep(SETTLE_MS);

      expect(heardByEditor(world).map((message) => message.kind)).toEqual(['ready']);
    });

    it.each(ROLES)('%s claiming ownership with a made up grant is refused and stays a visitor', async (_who, who) => {
      const world = await rig({ owner: refusing });
      const visitor = await visitorOn(world, 3, who);

      await visitor.say({ kind: OwnerKind.Hello, grant: 'forged' });
      await waitFor(() => visitor.kinds().includes(OwnerKind.Refused), 'the refusal');
      await visitor.say(CHAT_SEND);
      await visitor.say({ kind: 'ready' });
      await waitFor(() => heardByEditor(world).length > 0, 'ready');
      await sleep(SETTLE_MS);

      expect(heardByEditor(world).map((message) => message.kind)).toEqual(['ready']);
    });
  });

  it('refuses a grant that was issued to another account', async () => {
    const world = await rig({ owner: allowing('someone-else') });
    const visitor = await visitorOn(world, 3, ada);

    await visitor.say({ kind: OwnerKind.Hello, grant: 'theirs' });

    await waitFor(() => visitor.inbox.find((text) => text.includes(OwnerKind.Refused)), 'the refusal');
    expect(JSON.parse(visitor.inbox.find((text) => text.includes(OwnerKind.Refused))!)).toEqual({ kind: OwnerKind.Refused, reason: OwnerRefusal.NotTheOwner });
    await visitor.say(CHAT_SEND);
    await sleep(SETTLE_MS);
    expect(heardByEditor(world)).toEqual([]);
  });

  it('refuses a guest even with a grant', async () => {
    const world = await rig({ owner: allowing('guest:g1') });
    const visitor = await visitorOn(world, 3, guest);

    await visitor.say({ kind: OwnerKind.Hello, grant: 'x' });

    await waitFor(() => visitor.inbox.find((text) => text.includes(OwnerRefusal.Guest)), 'the refusal');
    await visitor.say(CHAT_SEND);
    await sleep(SETTLE_MS);
    expect(heardByEditor(world)).toEqual([]);
  });

  it('refuses a grant used over a socket that is not sealed to the host key', async () => {
    const world = await rig({ owner: allowing('ada'), sealed: false });
    const visitor = await visitorOn(world, 3, ada);

    await visitor.say({ kind: OwnerKind.Hello, grant: 'x' });

    await waitFor(() => visitor.inbox.find((text) => text.includes(OwnerRefusal.NotSealed)), 'the refusal');
    await visitor.say(CHAT_SEND);
    await sleep(SETTLE_MS);
    expect(heardByEditor(world).map((message) => message.kind)).toEqual([]);
  });

  it('refuses everything when the host has no way to verify an owner', async () => {
    const world = await rig();
    const visitor = await visitorOn(world, 3, ada);

    await visitor.say({ kind: OwnerKind.Hello, grant: 'x' });

    await waitFor(() => visitor.inbox.find((text) => text.includes(OwnerRefusal.NotConfigured)), 'the refusal');
  });

  it('refuses an expired grant, as the server says', async () => {
    const world = await rig({ owner: refusing });
    const visitor = await visitorOn(world, 3, ada);

    await visitor.say({ kind: OwnerKind.Hello, grant: 'expired' });

    await waitFor(() => visitor.kinds().includes(OwnerKind.Refused), 'the refusal');
    expect(visitor.kinds()).not.toContain(OwnerKind.Ready);
  });

  it('refuses a grant the second time, even from another socket', async () => {
    const world = await rig({ owner: allowing('ada', 'one-and-only') });
    const first = await visitorOn(world, 3, ada);
    const second = await visitorOn(world, 5, ada);

    await first.say({ kind: OwnerKind.Hello, grant: 'g' });
    await waitFor(() => first.kinds().includes(OwnerKind.Ready), 'first accepted');
    await second.say({ kind: OwnerKind.Hello, grant: 'g' });

    await waitFor(() => second.inbox.find((text) => text.includes(OwnerRefusal.Replayed)), 'the replay refusal');
    await second.say(CHAT_SEND);
    await sleep(SETTLE_MS);
    expect(heardByEditor(world)).toEqual([]);
  });

  describe('the owner device', () => {
    const owned = async (options: { recheckMs?: number; owner?: OwnerCheck } = {}) => {
      const world = await rig({ owner: options.owner ?? allowing('ada'), recheckMs: options.recheckMs });
      const phone = await visitorOn(world, 3, ada);
      await phone.say({ kind: OwnerKind.Hello, grant: 'valid' });
      await waitFor(() => phone.kinds().includes(OwnerKind.Ready), 'the owner to be accepted');

      return { world, phone };
    };

    it('sends and receives what a phone paired at home does, and nothing else', async () => {
      const { world, phone } = await owned();

      await phone.say(CHAT_SEND);
      await phone.say({ kind: 'ai-answer', id: 'p', optionId: 'allow', chat: 'c1' });
      await phone.say({ kind: 'edit', ask: { at: 'a.svelte:1:1', prop: 'color', value: 'red' } });
      await phone.say({ kind: 'git-push' });
      await waitFor(() => heardByEditor(world).length >= 2, 'the chat messages');
      await sleep(SETTLE_MS);

      expect(heardByEditor(world).map((message) => message.kind)).toEqual(['ai-send', 'ai-answer']);
      expect(heardByEditor(world)[0].by).toBeUndefined();

      world.editor.say(JSON.stringify({ kind: 'ai-chats', chats: [] }));
      world.editor.say(JSON.stringify({ kind: 'ai-event', chat: 'c1', event: { kind: 'done' } }));
      world.editor.say(JSON.stringify({ kind: 'git', branch: 'secret-branch' }));
      world.editor.say(JSON.stringify({ kind: 'teams', teams: [] }));
      await waitFor(() => phone.kinds().includes('ai-event'), 'the chat events');
      await sleep(SETTLE_MS);

      expect(phone.kinds().filter((kind) => !kind.startsWith('owner'))).toEqual(['ai-chats', 'ai-event']);
    });

    it('is the only socket of that account that gains this: the editor webview of the same account stays a visitor', async () => {
      const { world, phone } = await owned();
      const webview = await visitorOn(world, 5, ada);
      await webview.say({ kind: 'ready' });
      await waitFor(() => world.editor.sockets.length >= 2, 'second local socket');

      await webview.say(CHAT_SEND);
      world.editor.say(JSON.stringify({ kind: 'ai-chats', chats: [] }));
      await waitFor(() => phone.kinds().includes('ai-chats'), 'the owner device to hear');
      await sleep(SETTLE_MS);

      expect(heardByEditor(world).map((message) => message.kind)).toEqual(['ready']);
      expect(webview.kinds()).not.toContain('ai-chats');
    });

    it('delivers a message once and acknowledges it every time, so a resend after a lost link does not double it', async () => {
      const { world, phone } = await owned();

      await phone.say({ ...CHAT_SEND, cid: 'm1' });
      await phone.say({ ...CHAT_SEND, cid: 'm1' });
      await phone.say({ ...CHAT_SEND, cid: 'm2' });
      await waitFor(() => phone.inbox.filter((text) => text.includes('phone-ack')).length === 3, 'three acknowledgements');

      await sleep(SETTLE_MS);
      expect(heardByEditor(world).map((message) => message.kind)).toEqual(['ai-send', 'ai-send']);
      expect(heardByEditor(world).every((message) => message.cid === undefined)).toBe(true);
      expect(phone.inbox.filter((text) => text.includes('phone-ack')).map((text) => JSON.parse(text).cid)).toEqual(['m1', 'm1', 'm2']);
    });

    it('is cut as soon as the server says the account no longer owns the computer', async () => {
      let owns = true;
      const check: OwnerCheck = async (ask: OwnerAsk): Promise<OwnerAnswer> => (owns ? { reply: OwnerReply.Owner, userId: 'ada', ...('grant' in ask && { grantId: 'once' }) } : { reply: OwnerReply.Refused });
      const { world, phone } = await owned({ owner: check, recheckMs: 30 });

      owns = false;
      await waitFor(() => phone.closed.length > 0, 'the cut');

      expect(phone.closed[0].code).toBe(CLOSE_POLICY);
      await phone.say(CHAT_SEND);
      await sleep(SETTLE_MS);
      expect(heardByEditor(world)).toEqual([]);
    });

    it('keeps its standing through a server that cannot be reached for a moment, but not for long', async () => {
      let reachable = true;
      const check: OwnerCheck = async (ask: OwnerAsk): Promise<OwnerAnswer> => (reachable || 'grant' in ask ? { reply: OwnerReply.Owner, userId: 'ada', ...('grant' in ask && { grantId: 'once' }) } : { reply: OwnerReply.Unreachable });
      const { phone } = await owned({ owner: check, recheckMs: 20 });

      reachable = false;
      await sleep(40);
      expect(phone.closed).toEqual([]);

      await waitFor(() => phone.closed.length > 0, 'the cut after repeated misses');
    });
  });
});
