import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { FrameType, bytesFrame, decodeFrame, emptyFrame, encodeFrame, jsonFrame, jsonOf, textFrame, textOf, type AgentPresent, type Frame, type Present } from '../../../../packages/share-protocol/src/frame';
import { encodeVisitor } from '../../../../packages/share-protocol/src/visitor';
import { Approver, ToHost, ToView } from '../../messages';
import { AskKind, UNKNOWN_QUESTION } from '../../../../packages/share-protocol/src/ask';
import { shareClient, type ShareClient } from './client';
import type { OwnerCheck } from './owner-device';
import { OwnerReply } from './owner-device';
import type { Reach } from '../peer/away-lines';
import { Place } from './standing';
import { projectKey } from '../chats/all-chats';
import { Standing, standingOf } from './visitor-registry';
import type { HostAnswers } from './host-answers';
import { BIND_KEY, HOST_FP, VISITOR_FP, fakeRuntime, hello, sdpOf } from './p2p/fakes';
import { Transport } from './p2p/transport';
import type { PeerRuntime } from './p2p/runtime';
import type { PeerEndBody, PeerOfferBody } from '../../../../packages/share-protocol/src/p2p';

const WAIT_MS = 3000;
const ada = { userId: 'ada', name: 'Ada', role: 'editor' as const };
const vera = { userId: 'vera', name: 'Vera', role: 'viewer' as const };
const VISITOR_ORIGIN = 'https://abcdefghij.sessions.test';

const waitFor = async <T>(read: () => T | undefined | false, what = 'condition'): Promise<T> => {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    const value = read();
    if (value) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`timed out waiting for ${what}`);
};

const listen = (server: Server) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));

type Seen = { method?: string; url?: string; headers: IncomingMessage['headers']; body: string };

async function localServer(reply: (request: Seen, respond: (status: number, headers: Record<string, string | string[]>, body: string) => void) => void) {
  const seen: Seen[] = [];
  const sockets: { socket: WebSocket; messages: string[]; origin?: string; protocol: string; context?: string | string[]; url?: string; peer?: string | string[] }[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (c: Buffer) => chunks.push(c));
    request.on('end', () => {
      const entry = { method: request.method, url: request.url, headers: request.headers, body: Buffer.concat(chunks).toString() };
      seen.push(entry);
      reply(entry, (status, headers, body) => response.writeHead(status, headers).end(body));
    });
  });
  const wss = new WebSocketServer({ server, handleProtocols: (protocols) => [...protocols][0] ?? false });
  wss.on('connection', (socket, request) => {
    const entry = { socket, messages: [] as string[], origin: request.headers.origin, protocol: socket.protocol, context: request.headers['x-feega-context'], url: request.url, peer: request.headers['x-feega-peer'] };
    sockets.push(entry);
    socket.on('message', (data) => entry.messages.push(String(data)));
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}/`, seen, sockets, close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

async function fakeRelay(options: { olderRelay?: boolean; refuseTickets?: boolean; expireTicketsAfterMs?: number } = {}) {
  const frames: Frame[] = [];
  let host: WebSocket | null = null;
  let connections = 0;
  let token = '';
  const tokens: { token: string; via: 'header' | 'url' }[] = [];
  const server = createServer();
  const wss = new WebSocketServer({ server, verifyClient: ({ req }: { req: IncomingMessage }) => (!options.olderRelay || new URL(req.url ?? '', 'http://x').searchParams.has('token')) && !(options.refuseTickets && (req.headers.authorization ?? '').startsWith('Bearer ticket-')) });
  wss.on('connection', (socket, request) => {
    connections += 1;
    host = socket;
    const bearer = (request.headers.authorization ?? '').replace('Bearer ', '');
    const queried = new URL(request.url ?? '', 'http://x').searchParams.get('token') ?? '';
    token = bearer || queried;
    tokens.push({ token, via: bearer ? 'header' : 'url' });
    options.expireTicketsAfterMs !== undefined && token.startsWith('ticket-') && setTimeout(() => socket.close(1001), options.expireTicketsAfterMs);
    socket.on('message', (data: Buffer) => {
      const frame = decodeFrame(new Uint8Array(data));
      frame && frames.push(frame);
    });
  });
  const port = await listen(server);
  const send = (frame: Frame) => waitFor(() => host, 'host connection').then((socket) => socket?.send(encodeFrame(frame)));
  const next = (match: (frame: Frame) => boolean) => waitFor(() => {
    const at = frames.findIndex(match);
    return at >= 0 && frames.splice(at, 1)[0];
  }, 'a frame');
  return { url: `ws://127.0.0.1:${port}/host`, frames, send, next, pause: () => host?.pause(), connections: () => connections, token: () => token, tokens, drop: (code = 1006) => host?.close(code === 1006 ? 1001 : code), close: () => (wss.close(), server.closeAllConnections(), server.close()) };
}

let cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.splice(0).reverse().forEach((fn) => fn());
});

async function rig(options: { answers?: HostAnswers; visitorsCanEdit?: boolean; appUrl?: string | null; appNow?: () => string | null; projectRoot?: string; sleep?: (ms: number) => Promise<void>; hostName?: string; onPresence?: (v: Present[]) => void; onAgents?: (a: AgentPresent[]) => void; onEnded?: (why: string) => void; peers?: PeerRuntime; onTransport?: (transport: Transport) => void; place?: Place; machineOwner?: string; owner?: OwnerCheck; reach?: Reach } = {}) {
  const editor = await localServer((request, respond) => respond(200, { 'content-type': 'text/html' }, `<h1>editor ${request.url}</h1>`));
  const app = await localServer((request, respond) => respond(200, { 'content-type': 'text/plain', 'set-cookie': ['a=1', 'b=2'] }, `app ${request.method} ${request.url} ${request.body}`));
  const relay = await fakeRelay();
  const client: ShareClient = shareClient({ relayUrl: relay.url, hostToken: 'host-token', editorUrl: editor.url, appUrl: options.appUrl === null ? undefined : (options.appUrl ?? app.url), appNow: options.appNow, projectRoot: options.projectRoot, visitorOrigin: VISITOR_ORIGIN, hostName: options.hostName, sleep: options.sleep, onPresence: options.onPresence, onAgents: options.onAgents, onEnded: options.onEnded, answers: options.answers, peers: options.peers, onTransport: options.onTransport, place: options.place, machineOwner: options.machineOwner, owner: options.owner, reach: options.reach });
  cleanup.push(() => (client.close(), relay.close(), editor.close(), app.close()));
  await client.ready;
  return { editor, app, relay, client };
}

const reqHead = (id: number, path: string, headers: Record<string, string> = {}, method = 'GET') => jsonFrame(id, FrameType.ReqHead, { method, path, headers: { 'x-feega-visitor': encodeVisitor(ada), host: 'abcdefghij.sessions.test', ...headers } });

async function fetchVia(relay: Awaited<ReturnType<typeof fakeRelay>>, id: number, path: string, headers: Record<string, string> = {}) {
  await relay.send(reqHead(id, path, headers));
  await relay.send(emptyFrame(id, FrameType.ReqEnd));
  const head = jsonOf<{ status: number; headers: Record<string, string> }>(await relay.next((f) => f.streamId === id && f.type === FrameType.ResHead))!;
  let body = '';
  for (;;) {
    const frame = await relay.next((f) => f.streamId === id && (f.type === FrameType.ResBody || f.type === FrameType.ResEnd));
    if (frame.type === FrameType.ResEnd) {
      return { ...head, body };
    }
    body += textOf(frame.payload);
  }
}

describe('shareClient', () => {
  it('connects with the host token in a header, so it stays out of the URL', async () => {
    const { relay } = await rig();

    expect(relay.tokens).toEqual([{ token: 'host-token', via: 'header' }]);
  });

  it('reads a long body only as fast as the visitor takes it', async () => {
    const PIECE = Buffer.alloc(1024 * 1024);
    const PIECES = 200;
    let sent = 0;
    let open = true;
    const film = createServer((_request, response) => {
      response.on('close', () => (open = false));
      const more = () => {
        while (sent < PIECES && open) {
          sent++;
          if (!response.write(PIECE)) {
            response.once('drain', more);
            return;
          }
        }
        response.end();
      };
      more();
    });
    const { relay, client } = await rig({ appUrl: `http://127.0.0.1:${await listen(film)}/` });
    cleanup.push(() => (film.closeAllConnections(), film.close()));

    await relay.send(reqHead(1, '/film.mp4'));
    await relay.next((f) => f.type === FrameType.ResBody);
    relay.pause();
    await new Promise((done) => setTimeout(done, 1000));

    expect(sent).toBeLessThan(PIECES / 4);
    client.close();
    await waitFor(() => !open, 'the film to close');
  });

  describe('host tickets', () => {
    const connect = async (relay: Awaited<ReturnType<typeof fakeRelay>>, ticket?: () => Promise<string | null>, timing: { ticketLifetimeMs?: number; ticketSlackMs?: number } = {}) => {
      const editor = await localServer((_request, respond) => respond(200, {}, ''));
      const client = shareClient({ relayUrl: relay.url, hostToken: 'long-token', ticket, ...timing, editorUrl: editor.url, visitorOrigin: VISITOR_ORIGIN, sleep: async () => undefined });
      cleanup.push(() => (client.close(), relay.close(), editor.close()));
      await client.ready;

      return client;
    };

    it('asks for a fresh ticket on every connection and sends that instead of the long token', async () => {
      const relay = await fakeRelay();
      let issued = 0;
      await connect(relay, async () => `ticket-${++issued}`);

      relay.drop();

      await waitFor(() => relay.tokens.length === 2, 'the second connection');
      expect(relay.tokens).toEqual([{ token: 'ticket-1', via: 'header' }, { token: 'ticket-2', via: 'header' }]);
    });

    it('falls back to the long token when no ticket can be had, for instance on an older server', async () => {
      const relay = await fakeRelay();
      await connect(relay, async () => Promise.reject(new Error('404')));

      expect(relay.tokens).toEqual([{ token: 'long-token', via: 'header' }]);
    });

    it('retries once with the long token when the relay refuses the ticket', async () => {
      const relay = await fakeRelay({ refuseTickets: true });
      await connect(relay, async () => 'ticket-1');

      expect(relay.tokens).toEqual([{ token: 'long-token', via: 'header' }]);
    });

    it('asks for a new ticket after a drop, and falls back again when that one is refused', async () => {
      const relay = await fakeRelay({ refuseTickets: true });
      let issued = 0;
      await connect(relay, async () => `ticket-${++issued}`);

      relay.drop();

      await waitFor(() => relay.tokens.length === 2, 'the second connection');
      expect(issued).toBe(2);
      expect(relay.tokens.map((t) => t.token)).toEqual(['long-token', 'long-token']);
    });

    it('stays on the long token for the rest of the share when the relay ends a ticket connection at its expiry', async () => {
      const relay = await fakeRelay({ expireTicketsAfterMs: 100 });
      let issued = 0;
      await connect(relay, async () => `ticket-${++issued}`, { ticketLifetimeMs: 100, ticketSlackMs: 80 });

      await waitFor(() => relay.tokens.length === 2, 'the reconnection');
      relay.drop();
      await waitFor(() => relay.tokens.length === 3, 'the third connection');

      expect(relay.tokens.map((t) => t.token)).toEqual(['ticket-1', 'long-token', 'long-token']);
      expect(issued).toBe(1);
    });

    it('keeps asking for tickets when a ticket connection drops long before its expiry', async () => {
      const relay = await fakeRelay();
      let issued = 0;
      await connect(relay, async () => `ticket-${++issued}`, { ticketLifetimeMs: 60_000, ticketSlackMs: 5000 });

      relay.drop();

      await waitFor(() => relay.tokens.length === 2, 'the second connection');
      expect(relay.tokens.map((t) => t.token)).toEqual(['ticket-1', 'ticket-2']);
    });

    it('never puts the token in the URL, even when the relay refuses the header', async () => {
      const relay = await fakeRelay({ olderRelay: true });

      await expect(connect(relay, async () => 'ticket-1')).rejects.toThrow(/401/);
      expect(relay.tokens).toEqual([]);
    });
  });

  it('sends the owner to the editor of the project of the key, and keeps others on the shared project', async () => {
    const key = '0123456789abcdef';
    const second = await localServer((request, respond) => respond(200, { 'content-type': 'text/html' }, `<h1>second ${request.url}</h1>`));
    cleanup.push(second.close);
    const owner: OwnerCheck = async (ask) => ('userId' in ask && ask.userId === ada.userId ? { reply: OwnerReply.Owner, userId: ask.userId } : { reply: OwnerReply.Refused });
    const reach: Reach = { present: () => true, reach: async (asked) => (asked === key ? { key, url: second.url, secret: '' } : { key: asked, url: null, secret: '' }) };
    const { relay, editor } = await rig({ owner, reach });

    const mine = await fetchVia(relay, 20, `/?project=${key}`, { 'sec-fetch-dest': 'document' });
    const stale = await fetchVia(relay, 21, '/panel.js', { cookie: `feega_project=${key}` });
    expect(mine.body).toContain('second');
    expect(stale.body).toContain('second');
    expect(editor.seen).toEqual([]);

    const theirs = await fetchVia(relay, 22, `/?project=${key}`, { 'x-feega-visitor': encodeVisitor(vera), 'sec-fetch-dest': 'document' });
    expect(theirs.body).toContain('editor');
    expect(editor.seen).toHaveLength(1);
  });

  it('keeps what the owner says while the other project is still opening', async () => {
    const key = '0123456789abcdef';
    const second = await localServer((_request, respond) => respond(200, {}, ''));
    cleanup.push(second.close);
    let opened = () => {};
    const slow = new Promise<void>((resolve) => (opened = resolve));
    const owner: OwnerCheck = async (ask) => ('userId' in ask ? { reply: OwnerReply.Owner, userId: ask.userId } : { reply: OwnerReply.Refused });
    const reach: Reach = { present: () => true, reach: async () => (await slow, { key, url: second.url, secret: '' }) };
    const { relay } = await rig({ owner, reach });

    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: `/feega-host?project=${key}`, headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.Ready })));
    await new Promise((resolve) => setTimeout(resolve, 50));
    opened();

    const local = await waitFor(() => second.sockets[0], 'the other editor');
    await waitFor(() => local.messages[0], 'forwarded ready');
    expect(JSON.parse(local.messages[0])).toMatchObject({ kind: ToHost.Ready });
  });

  it('takes the key of the shared project as that project, with no one to reach', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-own-project-')));
    cleanup.push(() => rmSync(root, { recursive: true, force: true }));
    const owner: OwnerCheck = async (ask) => ('userId' in ask ? { reply: OwnerReply.Owner, userId: ask.userId } : { reply: OwnerReply.Refused });
    const { relay, editor } = await rig({ owner, projectRoot: root });

    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: `/feega-host?project=${projectKey(root)}`, headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));

    await waitFor(() => editor.sockets[0], 'the shared editor');
  });

  it('seats a device of the owner at the peer door of the other project, and hears nothing from it before it proves', async () => {
    const key = '0123456789abcdef';
    const second = await localServer((_request, respond) => respond(200, {}, ''));
    cleanup.push(second.close);
    const owner: OwnerCheck = async (ask) => ('userId' in ask ? { reply: OwnerReply.Owner, userId: ask.userId } : { reply: OwnerReply.Refused });
    const reach: Reach = { present: () => true, reach: async () => ({ key, url: second.url, secret: 'peer-secret' }) };
    const { relay } = await rig({ owner, reach });

    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: `/feega-host?project=${key}&device=1`, headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.AiSend, text: 'hi' })));

    const local = await waitFor(() => second.sockets[0], 'the peer door');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect({ url: local.url, peer: local.peer, heard: local.messages }).toEqual({ url: '/peer', peer: 'peer-secret', heard: [] });
  });

  it('refuses a project the computer does not know', async () => {
    const key = '0123456789abcdef';
    const owner: OwnerCheck = async (ask) => ('userId' in ask && ask.userId === ada.userId ? { reply: OwnerReply.Owner, userId: ask.userId } : { reply: OwnerReply.Refused });
    const reach: Reach = { present: () => true, reach: async (asked) => ({ key: asked, url: null, secret: '' }) };
    const { relay } = await rig({ owner, reach });

    await relay.send(reqHead(23, `/?project=${key}`));
    await relay.send(emptyFrame(23, FrameType.ReqEnd));

    const error = await relay.next((frame) => frame.type === FrameType.Error && frame.streamId === 23);
    expect(jsonOf<{ message: string }>(error)?.message).toContain('not open');
  });

  it('serves the editor page for a top level visit and the app for everything else', async () => {
    const { relay } = await rig();

    expect((await fetchVia(relay, 1, '/', { 'sec-fetch-dest': 'document' })).body).toBe('<h1>editor /</h1>');
    const app = await fetchVia(relay, 2, '/page?x=1', { 'sec-fetch-dest': 'iframe' });
    expect(app.body).toBe('app GET /page?x=1 ');
    expect(app.status).toBe(200);
    expect(app.headers['set-cookie']).toBe('a=1\nb=2');
  });

  it('presents itself to the local servers as the local origin and keeps the visitor away from the app', async () => {
    const { relay, app, editor } = await rig();

    await fetchVia(relay, 1, '/x', { origin: VISITOR_ORIGIN, referer: `${VISITOR_ORIGIN}/a`, cookie: 'k=v' });
    await fetchVia(relay, 2, '/panel.js');

    const seen = app.seen[0].headers;
    expect(seen.host).toBe(new URL(app.url).host);
    expect(seen.origin).toBe(new URL(app.url).origin);
    expect(seen.referer).toBe(`${new URL(app.url).origin}/a`);
    expect(seen['x-feega-visitor']).toBeUndefined();
    expect(seen.cookie).toBe('k=v');
    expect(seen['x-feega-share']).toBe('1');
    expect(editor.seen[0].headers['x-feega-visitor']).toBe(encodeVisitor(ada));
    expect(editor.seen[0].headers['x-feega-share']).toBeUndefined();
  });

  it('does not open a secret or a file outside the project', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-share-'));
    const { relay, app } = await rig({ projectRoot: root });

    await relay.send(reqHead(4, '/@fs/etc/passwd'));
    await relay.send(emptyFrame(4, FrameType.ReqEnd));
    await relay.send(reqHead(5, '/.env'));
    await relay.send(emptyFrame(5, FrameType.ReqEnd));
    await relay.send(reqHead(6, '/__open-in-editor?file=package.json'));
    await relay.send(emptyFrame(6, FrameType.ReqEnd));

    const errors = [
      await relay.next((frame) => frame.type === FrameType.Error && frame.streamId === 4),
      await relay.next((frame) => frame.type === FrameType.Error && frame.streamId === 5),
      await relay.next((frame) => frame.type === FrameType.Error && frame.streamId === 6)
    ];
    expect(errors.map((frame) => jsonOf<{ message: string }>(frame)?.message).every((message) => message?.includes('not part of the shared app'))).toBe(true);
    expect(app.seen).toEqual([]);

    await relay.send(reqHead(7, `/@fs${root}/src/App.svelte`));
    await relay.send(emptyFrame(7, FrameType.ReqEnd));
    await relay.next((frame) => frame.type === FrameType.ResHead && frame.streamId === 7);
    expect(app.seen.map((seen) => seen.url)).toEqual([`/@fs${root}/src/App.svelte`]);
  });

  it('does not follow a link inside the project that points at a file outside it', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-share-'));
    const outside = mkdtempSync(join(tmpdir(), 'feega-out-'));
    writeFileSync(join(outside, 'id_rsa'), 'secret');
    symlinkSync(join(outside, 'id_rsa'), join(root, 'notes.txt'));
    const { relay, app } = await rig({ projectRoot: root });

    await relay.send(reqHead(4, `/@fs${root}/notes.txt`));
    await relay.send(emptyFrame(4, FrameType.ReqEnd));

    const error = await relay.next((frame) => frame.type === FrameType.Error && frame.streamId === 4);
    expect(jsonOf<{ message: string }>(error)?.message).toContain('not part of the shared app');
    expect(app.seen).toEqual([]);
  });

  it('does not serve a public file that links out of the project', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-share-'));
    const outside = mkdtempSync(join(tmpdir(), 'feega-out-'));
    writeFileSync(join(outside, 'secret.txt'), 'secret');
    mkdirSync(join(root, 'public'));
    symlinkSync(join(outside, 'secret.txt'), join(root, 'public', 'notes.txt'));
    const { relay, app } = await rig({ projectRoot: root });

    await relay.send(reqHead(4, '/notes.txt'));
    await relay.send(emptyFrame(4, FrameType.ReqEnd));

    const error = await relay.next((frame) => frame.type === FrameType.Error && frame.streamId === 4);
    expect(jsonOf<{ message: string }>(error)?.message).toContain('not part of the shared app');
    expect(app.seen).toEqual([]);
  });

  it('forwards a request body', async () => {
    const { relay } = await rig();

    await relay.send(reqHead(1, '/save', {}, 'POST'));
    await relay.send(bytesFrame(1, FrameType.ReqBody, new TextEncoder().encode('he')));
    await relay.send(bytesFrame(1, FrameType.ReqBody, new TextEncoder().encode('llo')));
    await relay.send(emptyFrame(1, FrameType.ReqEnd));

    await relay.next((f) => f.type === FrameType.ResHead);
    const body = await relay.next((f) => f.type === FrameType.ResBody);
    expect(textOf(body.payload)).toBe('app POST /save hello');
  });

  it('reports an error on the stream when the local server is down', async () => {
    const { relay, app } = await rig();
    app.close();

    await relay.send(reqHead(7, '/x'));
    await relay.send(emptyFrame(7, FrameType.ReqEnd));

    const error = await relay.next((f) => f.type === FrameType.Error && f.streamId === 7);
    expect(jsonOf<{ message: string }>(error)?.message).toBeTruthy();
  });

  it('reports an error when it does not know the app yet', async () => {
    const { relay } = await rig({ appUrl: null });

    await relay.send(reqHead(8, '/x'));
    await relay.send(emptyFrame(8, FrameType.ReqEnd));

    expect(jsonOf<{ message: string }>(await relay.next((f) => f.type === FrameType.Error && f.streamId === 8))?.message).toMatch(/app/i);
  });

  it('serves the app once its address is known, when the share began before the site was up', async () => {
    let address: string | null = null;
    const { relay, app } = await rig({ appUrl: null, appNow: () => address });

    await relay.send(reqHead(8, '/x'));
    await relay.send(emptyFrame(8, FrameType.ReqEnd));
    await relay.next((f) => f.type === FrameType.Error && f.streamId === 8);
    address = app.url;
    const served = await fetchVia(relay, 9, '/x');

    expect(served.status).toBe(200);
    expect(served.body).toContain('app GET /x');
  });

  it('gives the editor channel to the editor server with the editor origin', async () => {
    const { relay, editor } = await rig();

    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.Ready })));

    const local = await waitFor(() => editor.sockets[0], 'local editor socket');
    await waitFor(() => local.messages[0], 'forwarded ready');
    expect(JSON.parse(local.messages[0])).toEqual({ kind: ToHost.Ready, by: { userId: 'ada', name: 'Ada', approver: Approver.Host } });
    expect(local.origin).toBe(new URL(editor.url).origin);
  });

  it('tells the editor server who is behind the socket', async () => {
    const { relay, editor, app } = await rig();

    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await relay.send(jsonFrame(4, FrameType.WsOpen, { path: '/echo', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));

    const local = await waitFor(() => editor.sockets[0], 'local editor socket');
    expect(standingOf(local.context)).toEqual({ standing: Standing.Visitor, visitor: expect.objectContaining({ userId: 'ada' }) });
    const tunneled = await waitFor(() => app.sockets[0], 'local app socket');
    expect(tunneled.context).toBeUndefined();
  });

  it('rewrites the app address for the visitor and learns it', async () => {
    const { relay, editor } = await rig({ appUrl: null });
    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    const local = await waitFor(() => editor.sockets[0], 'local editor socket');

    local.socket.send(JSON.stringify({ kind: ToView.App, url: 'http://127.0.0.1:5999/', route: '/' }));
    const message = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 3);

    expect(JSON.parse(textOf(message.payload)!)).toEqual({ kind: ToView.App, url: `${VISITOR_ORIGIN}/`, route: '/' });
  });

  it('sends other host messages to the visitor untouched', async () => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    const local = await waitFor(() => editor.sockets[0], 'local editor socket');

    local.socket.send(JSON.stringify({ kind: ToView.Status, text: 'hi' }));

    expect(JSON.parse(textOf((await relay.next((f) => f.type === FrameType.WsText)).payload)!)).toEqual({ kind: ToView.Status, text: 'hi' });
  });

  it('tells a visitor whose device the app runs on', async () => {
    const { relay, editor } = await rig({ hostName: 'Grace' });
    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    const local = await waitFor(() => editor.sockets[0], 'local editor socket');

    local.socket.send(JSON.stringify({ kind: ToView.Account, state: 'signed-in', email: 'grace@x.com' }));

    expect(JSON.parse(textOf((await relay.next((f) => f.type === FrameType.WsText)).payload)!).visitor.host).toBe('Grace');
  });

  it('rejects an edit from a viewer, answers the viewer and keeps it from the editor', async () => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(4, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(vera) }, protocols: [] }));
    const local = await waitFor(() => editor.sockets[0], 'local editor socket');

    await relay.send(textFrame(4, JSON.stringify({ kind: ToHost.Edit, ask: { at: 'a.svelte:1:1', prop: 'color', value: 'red' } })));
    await relay.send(textFrame(4, JSON.stringify({ kind: ToHost.Ready })));

    const answer = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 4);
    expect(JSON.parse(textOf(answer.payload)!)).toEqual({ kind: ToView.Edited, ok: false, reason: 'viewers cannot edit' });
    await waitFor(() => local.messages.length > 0, 'ready');
    expect(local.messages.map((m) => JSON.parse(m).kind)).toEqual([ToHost.Ready]);
  });

  it('hands a viewer comment to the editor stamped with the viewer, and tells a guest comments are read only', async () => {
    const { relay, editor } = await rig();
    const guest = { userId: 'guest:9', name: 'Guest', role: 'viewer' as const, guest: true as const };
    await relay.send(jsonFrame(4, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(vera) }, protocols: [] }));
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(guest) }, protocols: [] }));
    await waitFor(() => editor.sockets.length === 2, 'two local sockets');
    const add = JSON.stringify({ kind: ToHost.CommentAdd, draft: { body: 'Tighter' }, by: { userId: 'host', name: 'Host' } });

    await relay.send(textFrame(4, add));
    await relay.send(textFrame(5, add));

    await waitFor(() => editor.sockets[0].messages.length === 1, 'the viewer comment');
    expect(JSON.parse(editor.sockets[0].messages[0])).toMatchObject({ kind: ToHost.CommentAdd, by: { userId: 'vera', name: 'Vera' } });
    const refusal = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 5);
    expect(JSON.parse(textOf(refusal.payload)!)).toEqual({ kind: ToView.Edited, ok: false, reason: 'guests cannot comment' });
    expect(editor.sockets[1].messages).toEqual([]);
  });

  it('drops host only messages without telling the visitor', async () => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(4, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');

    await relay.send(textFrame(4, JSON.stringify({ kind: ToHost.Prefs, prefs: {} })));
    await relay.send(textFrame(4, JSON.stringify({ kind: ToHost.Ready })));

    await waitFor(() => editor.sockets[0].messages.length > 0, 'ready');
    expect(editor.sockets[0].messages).toEqual([JSON.stringify({ kind: ToHost.Ready, by: { userId: 'ada', name: 'Ada', approver: Approver.Host } })]);
    expect(relay.frames.filter((f) => f.type === FrameType.WsText)).toEqual([]);
  });

  it('lets an editor edit and locks the element against another editor', async () => {
    const { relay, editor } = await rig();
    const bo = { userId: 'bo', name: 'Bo', role: 'editor' as const };
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await relay.send(jsonFrame(6, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(bo) }, protocols: [] }));
    await waitFor(() => editor.sockets.length === 2, 'two local sockets');
    const edit = JSON.stringify({ kind: ToHost.Edit, ask: { at: 'a.svelte:1:1', prop: 'color', value: 'red' } });

    await relay.send(textFrame(5, edit));
    await relay.send(textFrame(6, edit));

    const refusal = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 6);
    expect(JSON.parse(textOf(refusal.payload)!)).toEqual({ kind: ToView.Edited, ok: false, reason: 'Ada is editing this element' });
    await waitFor(() => editor.sockets[0].messages.length === 1, 'the first edit');
    expect(editor.sockets[1].messages).toEqual([]);
  });

  it('stamps what a visitor sends with who sent it, whatever the visitor claims', async () => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');

    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.Edit, ask: { at: 'a.svelte:1:1', prop: 'color', value: 'red' }, by: { userId: 'host', name: 'Host' } })));

    await waitFor(() => editor.sockets[0].messages.length === 1, 'the edit');
    expect(JSON.parse(editor.sockets[0].messages[0]).by).toEqual({ userId: 'ada', name: 'Ada', approver: Approver.Host });
  });

  it('shows where a visitor points and what they selected, without sending it to the editor', async () => {
    const seen: Present[][] = [];
    const { relay, editor } = await rig({ onPresence: (v) => seen.push(v) });
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada }, { ...vera }] }));
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');

    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.Selected, at: { file: 'a.svelte', line: 3, col: 4 } })));
    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.Cursor, at: { x: 10, y: 20 } })));

    await waitFor(() => seen.at(-1)?.[0]?.cursor, 'the cursor');
    expect(seen.at(-1)).toEqual([{ ...ada, selection: 'a.svelte:3:4', cursor: { x: 10, y: 20 } }, vera]);
    expect(editor.sockets[0].messages).toEqual([]);
  });

  it('shows the view a visitor is in, dropping local paths', async () => {
    const { relay, editor, client } = await rig({});
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada }] }));
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');
    const view = { route: '/pricing', kind: 'component', component: { name: 'Card', file: 'src/Card.svelte' }, size: 'phone' };

    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.View, at: view })));
    await waitFor(() => client.visitors()[0]?.view, 'the view');
    expect(client.visitors()[0].view).toEqual(view);

    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.View, at: { ...view, component: { name: 'Card', file: '/Users/ada/Card.svelte' } } })));
    await waitFor(() => !client.visitors()[0]?.view?.component, 'the path dropped');
    expect(editor.sockets[0].messages).toEqual([]);
  });

  it('forgets the pointer and selection when the visitor clears them or leaves', async () => {
    const seen: Present[][] = [];
    const { relay, editor, client } = await rig({ onPresence: (v) => seen.push(v) });
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada }] }));
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');
    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.Cursor, at: { x: 1, y: 2 } })));
    await waitFor(() => client.visitors()[0]?.cursor, 'the cursor');

    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.Cursor, at: null })));
    await waitFor(() => !client.visitors()[0]?.cursor, 'the cursor gone');
    await relay.send(textFrame(5, JSON.stringify({ kind: ToHost.Selected, at: { file: 'a.svelte', line: 1, col: 1 } })));
    await waitFor(() => client.visitors()[0]?.selection, 'the selection');
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [] }));
    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada }] }));

    await waitFor(() => seen.length >= 6, 'updates');
    expect(client.visitors()).toEqual([ada]);
  });

  it('refuses a message that is not json from a visitor', async () => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');

    await relay.send(textFrame(3, 'not json'));
    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.Ready })));

    await waitFor(() => editor.sockets[0].messages.length > 0, 'ready');
    expect(editor.sockets[0].messages).toEqual([JSON.stringify({ kind: ToHost.Ready, by: { userId: 'ada', name: 'Ada', approver: Approver.Host } })]);
  });

  const HOST_ONLY_KINDS = [ToHost.Edit, ToHost.Revert, ToHost.ImageUpload, 'plugin-install', 'ai-send', 'git-push', 'external', 'share-role'];
  const guest = { userId: 'guest:abc', name: 'Guest', role: 'viewer' as const };

  it.each([
    ['a viewer', vera, Approver.Nobody],
    ['a guest', guest, Approver.Host]
  ])('drops every editor message that %s sends as a binary frame', async (_who, visitor, approver) => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(visitor) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');

    for (const kind of HOST_ONLY_KINDS) {
      await relay.send(bytesFrame(3, FrameType.WsBinary, new TextEncoder().encode(JSON.stringify({ kind, ask: { at: 'a.svelte:1:1' } }))));
    }
    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.Ready })));

    await waitFor(() => editor.sockets[0].messages.length > 0, 'ready');
    expect(editor.sockets[0].messages).toEqual([JSON.stringify({ kind: ToHost.Ready, by: { userId: visitor.userId, name: visitor.name, approver } })]);
  });

  it('drops a binary frame from an editor too, because the editor channel speaks text only', async () => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets[0], 'local editor socket');

    await relay.send(bytesFrame(3, FrameType.WsBinary, new TextEncoder().encode(JSON.stringify({ kind: ToHost.Revert }))));
    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.Ready })));

    await waitFor(() => editor.sockets[0].messages.length > 0, 'ready');
    expect(editor.sockets[0].messages).toHaveLength(1);
  });

  it('tunnels an app websocket untouched, protocols included', async () => {
    const { relay, app } = await rig();

    await relay.send(jsonFrame(9, FrameType.WsOpen, { path: '/?token=abc', headers: { 'x-feega-visitor': encodeVisitor(vera), origin: VISITOR_ORIGIN }, protocols: ['vite-hmr'] }));
    const local = await waitFor(() => app.sockets[0], 'local hmr socket');
    expect(local.protocol).toBe('vite-hmr');
    expect(local.origin).toBe(new URL(app.url).origin);

    await relay.send(textFrame(9, '{"type":"ping"}'));
    await waitFor(() => local.messages[0], 'forwarded text');
    expect(local.messages[0]).toBe('{"type":"ping"}');

    local.socket.send('{"type":"update"}');
    expect(textOf((await relay.next((f) => f.type === FrameType.WsText && f.streamId === 9)).payload)).toBe('{"type":"update"}');
    local.socket.send(Buffer.from([1, 2]));
    expect([...(await relay.next((f) => f.type === FrameType.WsBinary && f.streamId === 9)).payload]).toEqual([1, 2]);
  });

  it('passes a visitor only the dev server messages that keep reloads alive, never a plugin event or binary', async () => {
    const { relay, app } = await rig();

    await relay.send(jsonFrame(9, FrameType.WsOpen, { path: '/', headers: { 'x-feega-visitor': encodeVisitor(vera), origin: VISITOR_ORIGIN }, protocols: ['vite-hmr'] }));
    const local = await waitFor(() => app.sockets[0], 'local hmr socket');

    await relay.send(textFrame(9, '{"type":"custom","event":"db:run","data":"drop table users"}'));
    await relay.send(bytesFrame(9, FrameType.WsBinary, new Uint8Array([1, 2])));
    await relay.send(textFrame(9, 'not json'));
    await relay.send(textFrame(9, '{"type":"custom","event":"vite:invalidate","data":{"path":"/a.ts"}}'));
    await relay.send(textFrame(9, '{"event":"ping","page":"/"}'));

    await waitFor(() => local.messages.length === 2 && local.messages, 'the allowed messages');
    expect(local.messages).toEqual(['{"type":"custom","event":"vite:invalidate","data":{"path":"/a.ts"}}', '{"event":"ping","page":"/"}']);
  });

  it('closes the local socket when the relay closes the stream and tells the relay when the local one closes', async () => {
    const { relay, app } = await rig();
    await relay.send(jsonFrame(9, FrameType.WsOpen, { path: '/', headers: { 'x-feega-visitor': encodeVisitor(vera) }, protocols: [] }));
    await relay.send(jsonFrame(10, FrameType.WsOpen, { path: '/', headers: { 'x-feega-visitor': encodeVisitor(vera) }, protocols: [] }));
    await waitFor(() => app.sockets.length === 2, 'two sockets');

    await relay.send(jsonFrame(9, FrameType.WsClose, { code: 1000, reason: 'bye' }));
    await waitFor(() => app.sockets[0].socket.readyState === 3, 'closed local socket');

    app.sockets[1].socket.close(1000, 'server done');
    const closed = await relay.next((f) => f.type === FrameType.WsClose && f.streamId === 10);
    expect(jsonOf<{ code: number }>(closed)?.code).toBe(1000);
  });

  it('aborts a local request when the relay reports the stream cancelled', async () => {
    const slow = await localServer(() => undefined);
    cleanup.push(slow.close);
    const relay = await fakeRelay();
    const client = shareClient({ relayUrl: relay.url, hostToken: 't', editorUrl: slow.url, visitorOrigin: VISITOR_ORIGIN });
    cleanup.push(() => (client.close(), relay.close()));
    await client.ready;
    await relay.send(reqHead(11, '/panel.js'));
    await relay.send(emptyFrame(11, FrameType.ReqEnd));
    await waitFor(() => slow.seen.length === 1, 'the local request');

    await relay.send(jsonFrame(11, FrameType.Error, { message: 'cancelled' }));

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(relay.frames.filter((f) => f.streamId === 11)).toEqual([]);
  });

  it('reports who is here and can kick someone', async () => {
    const seen: Present[][] = [];
    const { relay, client } = await rig({ onPresence: (v) => seen.push(v) });

    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada }] }));

    await waitFor(() => seen.length === 1, 'presence');
    expect(seen[0]).toEqual([ada]);
    expect(client.visitors()).toEqual([ada]);
    client.kick('ada');
    const kick = await relay.next((f) => f.type === FrameType.Kick);
    expect(kick.streamId).toBe(0);
    expect(jsonOf(kick)).toEqual({ userId: 'ada' });
  });

  it('reconnects with a growing delay after the relay drops it', async () => {
    const delays: number[] = [];
    const { relay } = await rig({ sleep: async (ms) => void delays.push(ms) });

    relay.drop();
    await waitFor(() => relay.connections() === 2, 'a reconnect');
    relay.drop();
    await waitFor(() => relay.connections() === 3, 'a second reconnect');

    expect(delays.length).toBeGreaterThanOrEqual(2);
    expect(delays[1]).toBeGreaterThanOrEqual(delays[0]);
  });

  it('stops for good when the session ended or another host replaced it', async () => {
    const ended: string[] = [];
    const { relay } = await rig({ onEnded: (why) => ended.push(why), sleep: async () => undefined });

    relay.drop(4001);

    await waitFor(() => ended.length === 1, 'ended');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(relay.connections()).toBe(1);
    expect(ended).toEqual(['replaced']);
  });

  it('stops for good on idle and expiry', async () => {
    for (const [code, why] of [[4000, 'idle'], [4002, 'expired']] as const) {
      const ended: string[] = [];
      const { relay } = await rig({ onEnded: (w) => ended.push(w), sleep: async () => undefined });

      relay.drop(code);

      await waitFor(() => ended.length === 1, 'ended');
      expect(ended).toEqual([why]);
    }
  });

  it('tells the relay a visitor changed role and gates edits by the new role at once', async () => {
    const { relay, editor, client } = await rig();
    await relay.send(jsonFrame(4, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(vera) }, protocols: [] }));
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets.length === 2, 'two local sockets');
    const edit = JSON.stringify({ kind: ToHost.Edit, ask: { at: 'a.svelte:1:1', prop: 'color', value: 'red' } });

    client.setRole('vera', 'editor');
    client.setRole('ada', 'viewer');

    expect(jsonOf((await relay.next((f) => f.type === FrameType.Role && jsonOf<{ userId: string }>(f)?.userId === 'vera'))!)).toEqual({ userId: 'vera', role: 'editor' });
    expect(jsonOf((await relay.next((f) => f.type === FrameType.Role))!)).toEqual({ userId: 'ada', role: 'viewer' });
    await relay.send(textFrame(4, edit));
    await relay.send(textFrame(5, edit));
    const refusal = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 5);
    expect(JSON.parse(textOf(refusal.payload)!)).toEqual({ kind: ToView.Edited, ok: false, reason: 'viewers cannot edit' });
    await waitFor(() => editor.sockets[0].messages.length === 1, 'the promoted edit');
    expect(editor.sockets[1].messages).toEqual([]);
  });

  it('follows a role the relay announces, as when the web app lowers a member', async () => {
    const { relay, editor } = await rig();
    await relay.send(jsonFrame(5, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await waitFor(() => editor.sockets.length === 1, 'a local socket');
    const edit = JSON.stringify({ kind: ToHost.Edit, ask: { at: 'a.svelte:1:1', prop: 'color', value: 'red' } });

    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [{ ...ada, role: 'viewer' }] }));
    await relay.send(textFrame(5, edit));

    const refusal = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 5);
    expect(JSON.parse(textOf(refusal.payload)!)).toEqual({ kind: ToView.Edited, ok: false, reason: 'viewers cannot edit' });
    expect(editor.sockets[0].messages).toEqual([]);
  });

  it('tells the relay the session is over before it disconnects', async () => {
    const { relay, client } = await rig();

    client.close();

    const close = await relay.next((f) => f.type === FrameType.Close);
    expect(close.streamId).toBe(0);
    expect(close.payload).toHaveLength(0);
  });

  it('does not reconnect after close', async () => {
    const { relay, client } = await rig({ sleep: async () => undefined });

    client.close();
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(relay.connections()).toBe(1);
  });

  it('refuses a first connection the relay rejects', async () => {
    const server = createServer();
    server.on('upgrade', (_request, socket) => socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n'));
    const port = await listen(server);
    cleanup.push(() => (server.closeAllConnections(), server.close()));
    const client = shareClient({ relayUrl: `ws://127.0.0.1:${port}/host`, hostToken: 'bad', editorUrl: 'http://127.0.0.1:1/', visitorOrigin: VISITOR_ORIGIN });

    await expect(client.ready).rejects.toThrow(/401/);
  });

  it('answers a question from the relay with what the editor knows', async () => {
    const { relay } = await rig({ answers: async (kind) => ({ text: `answer to ${kind}`, png: null }) });

    await relay.send(jsonFrame(9, FrameType.Ask, { kind: AskKind.Selection }));
    const reply = await relay.next((f) => f.streamId === 9 && f.type === FrameType.Answer);

    expect(jsonOf(reply)).toEqual({ text: 'answer to selection', png: null });
  });

  it('hands the path and content of a file question to the host', async () => {
    const answers = vi.fn(async () => ({ text: 'written', png: null }));
    const { relay } = await rig({ answers });

    await relay.send(jsonFrame(8, FrameType.Ask, { kind: AskKind.WriteFile, args: { path: 'src/a.ts', content: 'x' } }));
    const reply = await relay.next((f) => f.streamId === 8 && f.type === FrameType.Answer);

    expect(answers).toHaveBeenCalledWith(AskKind.WriteFile, { path: 'src/a.ts', content: 'x' }, 'other');
    expect(jsonOf(reply)).toEqual({ text: 'written', png: null });
  });

  it('answers with nothing when the host cannot answer', async () => {
    const { relay } = await rig();

    await relay.send(jsonFrame(3, FrameType.Ask, { kind: AskKind.Screenshot }));
    const reply = await relay.next((f) => f.streamId === 3 && f.type === FrameType.Answer);

    expect(jsonOf(reply)).toEqual({ text: null, png: null });
  });

  it('says it does not know a question, so the agent is told to update the host', async () => {
    const { relay } = await rig({ answers: async () => ({ text: 'x', png: null }) });

    await relay.send(jsonFrame(4, FrameType.Ask, { kind: 'files' }));

    const reply = await relay.next((f) => f.type === FrameType.Answer);
    expect(reply.streamId).toBe(4);
    expect(jsonOf(reply)).toEqual({ text: null, png: null, error: UNKNOWN_QUESTION });
  });

  it('shows the agents the relay says are connected', async () => {
    const seen: AgentPresent[][] = [];
    const { relay } = await rig({ onAgents: (agents) => seen.push(agents) });

    await relay.send(jsonFrame(0, FrameType.Presence, { visitors: [], agents: [{ userId: 'u1', name: 'Claude' }] }));

    await waitFor(() => seen.at(-1)?.length, 'the agent');
    expect(seen.at(-1)).toEqual([{ userId: 'u1', name: 'Claude' }]);
  });

  it('shows a Cloud chat event only to its author and refuses writing another owner chat', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-cloud-chats-'));
    mkdirSync(join(root, '.feega/chats'), { recursive: true });
    writeFileSync(join(root, '.feega/chats/index.json'), JSON.stringify({ c1: { id: 'c1', author: 'ada' }, c2: { id: 'c2', author: 'bo' } }));
    const { relay, editor } = await rig({ place: Place.CloudMachine, projectRoot: root, machineOwner: 'ada' });
    const bo = { userId: 'bo', name: 'Bo', role: 'editor' as const };
    await relay.send(jsonFrame(3, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(ada) }, protocols: [] }));
    await relay.send(jsonFrame(4, FrameType.WsOpen, { path: '/feega-host', headers: { 'x-feega-visitor': encodeVisitor(bo) }, protocols: [] }));
    await waitFor(() => editor.sockets.length === 2, 'two local editor sockets');

    const event = JSON.stringify({ kind: ToView.AiEvent, chat: 'c1', event: { kind: 'text', text: 'secret' } });
    editor.sockets.forEach((socket) => socket.socket.send(event));
    const mine = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 3);
    expect(JSON.parse(textOf(mine.payload)!)).toMatchObject({ kind: ToView.AiEvent, chat: 'c1' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(relay.frames.filter((f) => f.type === FrameType.WsText && f.streamId === 4)).toEqual([]);

    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.AiRename, chat: 'c2', title: 'Stolen' })));
    const refusal = await relay.next((f) => f.type === FrameType.WsText && f.streamId === 3);
    expect(JSON.parse(textOf(refusal.payload)!)).toMatchObject({ kind: ToView.Edited, ok: false });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(editor.sockets.every((socket) => socket.messages.every((message) => !message.includes('Stolen')))).toBe(true);

    await relay.send(textFrame(3, JSON.stringify({ kind: ToHost.AiRename, chat: 'c1', title: 'Mine' })));
    await waitFor(() => editor.sockets.some((socket) => socket.messages.some((message) => message.includes('Mine'))), 'own chat rename');
  });
});

describe('direct peers', () => {
  const peerOffer = (over: Partial<PeerOfferBody> = {}) => jsonFrame(0, FrameType.PeerOffer, { peerId: 'peer-1', visitor: ada, sdp: sdpOf(VISITOR_FP), fp: VISITOR_FP, bindKey: BIND_KEY, expMs: Date.now() + 3_600_000, stun: [], ...over } satisfies PeerOfferBody);

  async function direct(options: Parameters<typeof rig>[0] = {}) {
    const fake = fakeRuntime();
    const made = await rig({ ...options, peers: fake.runtime });
    const join = async (over: Partial<PeerOfferBody> = {}) => {
      await made.relay.send(peerOffer(over));
      await made.relay.next((f) => f.type === FrameType.PeerAnswer);
      const peer = fake.made[fake.made.length - 1];
      peer.channel.receive(await hello(over.peerId ?? 'peer-1'));
      await waitFor(() => peer.channel.frames().some((f) => f.type === FrameType.PeerHello), 'the host hello');
      return peer;
    };
    const reply = async (peer: (typeof fake.made)[number], id: number) => {
      const head = await waitFor(() => peer.channel.frames().find((f) => f.streamId === id && f.type === FrameType.ResHead), 'a response');
      await waitFor(() => peer.channel.frames().some((f) => f.streamId === id && f.type === FrameType.ResEnd), 'the end');
      const body = peer.channel.frames().filter((f) => f.streamId === id && f.type === FrameType.ResBody).map((f) => textOf(f.payload)).join('');
      return { ...jsonOf<{ status: number }>(head)!, body };
    };
    return { ...made, fake, join, reply };
  }

  it('announces direct connections to the relay only when it can make them', async () => {
    const without = await rig();
    const withRuntime = await direct();

    await withRuntime.relay.next((f) => f.type === FrameType.PeerCaps);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(without.relay.frames.filter((f) => f.type === FrameType.PeerCaps)).toEqual([]);
  });

  it('answers an offer the relay hands over, on the control stream', async () => {
    const { relay } = await direct();

    await relay.send(peerOffer());
    const answer = await relay.next((f) => f.type === FrameType.PeerAnswer);

    expect(answer.streamId).toBe(0);
    expect(jsonOf(answer)).toEqual({ peerId: 'peer-1', sdp: sdpOf(HOST_FP), fp: HOST_FP });
  });

  it('serves a request that comes over the channel from the local app, as the visitor the relay named', async () => {
    const { app, editor, join, reply } = await direct();
    const peer = await join();
    const spoof = encodeVisitor({ userId: 'someone-else', name: 'X', role: 'editor' });

    peer.channel.receive(jsonFrame(1, FrameType.ReqHead, { method: 'GET', path: '/page?x=1', headers: { 'x-feega-visitor': spoof } }));
    peer.channel.receive(emptyFrame(1, FrameType.ReqEnd));
    peer.channel.receive(jsonFrame(2, FrameType.ReqHead, { method: 'GET', path: '/', headers: { 'x-feega-visitor': spoof } }));
    peer.channel.receive(emptyFrame(2, FrameType.ReqEnd));

    expect(await reply(peer, 1)).toMatchObject({ status: 200, body: 'app GET /page?x=1 ' });
    await reply(peer, 2);
    expect(app.seen[0].headers['x-feega-visitor']).toBeUndefined();
    expect(JSON.parse(String(editor.seen[0].headers['x-feega-visitor'])).userId).toBe('ada');
  });

  it('keeps a stream id used by the relay and by a peer apart', async () => {
    const { relay, join, reply } = await direct();
    const peer = await join();

    await relay.send(reqHead(1, '/from-relay'));
    await relay.send(emptyFrame(1, FrameType.ReqEnd));
    peer.channel.receive(jsonFrame(1, FrameType.ReqHead, { method: 'GET', path: '/from-peer', headers: {} }));
    peer.channel.receive(emptyFrame(1, FrameType.ReqEnd));

    expect((await reply(peer, 1)).body).toBe('app GET /from-peer ');
    const head = await relay.next((f) => f.streamId === 1 && f.type === FrameType.ResBody);
    expect(textOf(head.payload)).toBe('app GET /from-relay ');
  });

  it('refuses a peer the shared app does not allow, the way the relay does', async () => {
    const { app, join, reply } = await direct();
    const peer = await join({ visitor: { ...ada, role: 'viewer' } });

    peer.channel.receive(jsonFrame(1, FrameType.ReqHead, { method: 'POST', path: '/api', headers: {} }));
    peer.channel.receive(jsonFrame(2, FrameType.ReqHead, { method: 'GET', path: '/__open-in-editor?file=a', headers: {} }));
    peer.channel.receive(jsonFrame(3, FrameType.ReqHead, { method: 'GET', path: 'http://10.0.0.5/admin', headers: {} }));

    expect((await reply(peer, 1)).status).toBe(405);
    expect((await reply(peer, 2)).status).toBe(403);
    expect((await reply(peer, 3)).status).toBe(400);
    expect(app.seen).toEqual([]);
  });

  it('opens a socket for a peer on the app and relays messages', async () => {
    const { app, join } = await direct();
    const peer = await join();

    peer.channel.receive(jsonFrame(5, FrameType.WsOpen, { path: '/hmr', headers: {}, protocols: [] }));
    await waitFor(() => app.sockets.length === 1, 'the app socket');
    peer.channel.receive(textFrame(5, JSON.stringify({ type: 'ping' })));
    app.sockets[0].socket.send('{"type":"connected"}');

    await waitFor(() => app.sockets[0].messages.length === 1, 'the message');
    await waitFor(() => peer.channel.frames().some((f) => f.streamId === 5 && f.type === FrameType.WsText), 'the reply');
  });

  it('counts a peer as present, with its role, and forgets it when it leaves', async () => {
    const seen: Present[][] = [];
    const { client, join, fake } = await direct({ onPresence: (visitors) => seen.push(visitors) });
    await join();

    expect(client.visitors()).toEqual([ada]);
    expect(seen.at(-1)).toEqual([ada]);
    fake.made[0].dropped();

    await waitFor(() => client.visitors().length === 0, 'the peer to leave');
    expect(seen.at(-1)).toEqual([]);
  });

  it('closes the peers of someone it kicks and tells the relay', async () => {
    const { client, relay, join } = await direct();
    const peer = await join();

    client.kick('ada');

    expect(peer.channel.closed).toBe(true);
    expect(jsonOf((await relay.next((f) => f.type === FrameType.Kick)))).toEqual({ userId: 'ada' });
  });

  it('applies a role change to a connected peer', async () => {
    const { client, join, reply } = await direct();
    const peer = await join();

    client.setRole('ada', 'viewer');
    peer.channel.receive(jsonFrame(1, FrameType.ReqHead, { method: 'POST', path: '/api', headers: {} }));

    expect((await reply(peer, 1)).status).toBe(405);
  });

  it('tells the relay when a peer goes away by itself, so its seat is freed', async () => {
    const { relay, join, fake } = await direct();
    await join();

    fake.made[0].dropped();

    const end = await relay.next((f) => f.type === FrameType.PeerEnd);
    expect(jsonOf<PeerEndBody>(end)).toEqual({ peerId: 'peer-1', reason: 'connection lost' });
  });

  it('closes a peer, or every peer, when the relay says so', async () => {
    const { relay, join } = await direct();
    const first = await join({ peerId: 'a' });
    const second = await join({ peerId: 'b' });

    await relay.send(jsonFrame(0, FrameType.PeerEnd, { peerId: 'a', reason: 'closed' }));
    await waitFor(() => first.channel.closed, 'peer a to close');
    expect(second.channel.closed).toBe(false);
    await relay.send(jsonFrame(0, FrameType.PeerEnd, { reason: 'expired' }));

    await waitFor(() => second.channel.closed, 'peer b to close');
  });

  it('closes the peers when the relay connection is lost, as it can no longer hear a revoke', async () => {
    const { relay, join } = await direct({ sleep: async () => undefined });
    const peer = await join();

    relay.drop();

    await waitFor(() => peer.channel.closed, 'the peer to close');
  });

  it('closes the peers when the share is closed', async () => {
    const { client, join } = await direct();
    const peer = await join();

    client.close();

    expect(peer.channel.closed).toBe(true);
  });

  it('counts a direct connection when a peer joins and a fallback when a visitor reports one', async () => {
    const seen: Transport[] = [];
    const { relay, join } = await direct({ onTransport: (transport) => seen.push(transport) });

    await join();
    await relay.send(jsonFrame(0, FrameType.PeerReport, { outcome: 'fallback' }));
    await relay.send(jsonFrame(0, FrameType.PeerReport, { outcome: 'p2p' }));
    await relay.send(jsonFrame(0, FrameType.PeerReport, { outcome: 'bogus' }));

    await waitFor(() => seen.length >= 2, 'both counts');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(seen).toEqual([Transport.P2p, Transport.Fallback]);
  });

  it('does not let a peer reach the questions only the relay may ask', async () => {
    const answers = vi.fn(async () => ({ text: 'secret', png: null }));
    const { join } = await direct({ answers });
    const peer = await join();

    peer.channel.receive(jsonFrame(9, FrameType.Ask, { kind: AskKind.Screenshot }));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(answers).not.toHaveBeenCalled();
    expect(peer.channel.frames().filter((f) => f.type === FrameType.Answer)).toEqual([]);
  });
});

const ACCEPT_SALT = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const KEEP_ALIVE_MS = 100;

describe('a connection to the relay that went quiet', () => {
  it('is replaced when it stays open and says nothing', async () => {
    let connections = 0;
    const relay = createServer();
    relay.on('upgrade', (request, socket) => {
      connections += 1;
      socket.on('error', () => undefined);
      const accept = createHash('sha1').update(`${request.headers['sec-websocket-key']}${ACCEPT_SALT}`).digest('base64');
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
      socket.resume();
    });
    const port = await listen(relay);
    const client = shareClient({ relayUrl: `ws://127.0.0.1:${port}/host`, hostToken: 't', editorUrl: 'http://127.0.0.1:1/', visitorOrigin: VISITOR_ORIGIN, keepAliveMs: KEEP_ALIVE_MS });

    await waitFor(() => connections > 1, 'a second connection');

    client.close();
    relay.closeAllConnections();
    relay.close();
  });

  it('is given up when the handshake is never answered', async () => {
    const mute = createTcpServer((socket) => socket.on('error', () => undefined));
    await new Promise<void>((resolve) => mute.listen(0, '127.0.0.1', resolve));
    const ended = vi.fn();
    const client = shareClient({ relayUrl: `ws://127.0.0.1:${(mute.address() as AddressInfo).port}/host`, hostToken: 't', editorUrl: 'http://127.0.0.1:1/', visitorOrigin: VISITOR_ORIGIN, keepAliveMs: KEEP_ALIVE_MS, onEnded: ended });

    await expect(client.ready).rejects.toThrow('did not answer');
    await waitFor(() => ended.mock.calls.length > 0, 'the end');

    client.close();
    mute.close();
  });

  it('is kept while it answers', async () => {
    const relay = await fakeRelay();
    const client = shareClient({ relayUrl: relay.url, hostToken: 't', editorUrl: 'http://127.0.0.1:1/', visitorOrigin: VISITOR_ORIGIN, keepAliveMs: KEEP_ALIVE_MS });
    await client.ready;

    await new Promise((resolve) => setTimeout(resolve, KEEP_ALIVE_MS * 6));

    expect(relay.connections()).toBe(1);
    client.close();
    relay.close();
  });
});
