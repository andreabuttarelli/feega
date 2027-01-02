import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { rejectsRequest } from './local-guard';
import { WebSocket, WebSocketServer } from 'ws';
import { SOCKET_PATH, ToView, type Authored, type HostMessage, type ViewMessage } from '../messages';
import { EDIT_ANSWERED, editIdOf, type Receipt } from '../edit-receipts';
import type { Transport } from './platform';
import { FeegaServer, feegaHeaders } from './feega-server';
import { bootLayout } from './boot-layout';
import { editorAsset, NEVER_CACHED } from './editor-assets';
import { panelHtml, type PanelTheme } from './panel-html';
import { authorOf } from './content/content-role';
import { editGate } from './share/gate';
import { approverOf, Place, Standing as ShareStanding, standingOf as visitorStanding } from './share/standing';
import { chatLedger } from './share/chat-ledger';
import { viewForVisitor } from './share/view-filter';
import { serveLanding, type Landing } from './landing-server';
import { CONTEXT_HEADER, Standing, standingOf, type Known } from './share/visitor-registry';
import { fileStorage, openBook, phoneBookPath, type BookStorage } from './phone/device-book';
import { Pairing } from './phone/pairing';
import type { Peer } from './phone/phone-session';
import type { Elsewhere } from './phone/elsewhere';
import { phoneSays, VIA_PHONE } from './phone/phone-standing';
import { opensDoor, seatedPeer, PEER_PATH, type PeerDoor } from './peer/door';
import { computerLabel, lanAddress, lanAddresses, localNames, phoneServer } from './phone/phone-server';
import { phoneRoutes } from './phone/phone-routes';
import { MAX_WAITING_BYTES } from './socket-relay';

const HOST = '127.0.0.1';
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;

const DARK: PanelTheme = {
  bodyClass: 'vscode-dark',
  variables: {
    '--vscode-editor-background': '#1e1e1e',
    '--vscode-sideBar-background': '#181818',
    '--vscode-foreground': '#cccccc',
    '--vscode-panel-border': '#2b2b2b',
    '--vscode-font-family': 'system-ui, -apple-system, sans-serif'
  }
};

export type EditorServer = { url: string; transport: Transport; close: () => Promise<void> };

const PHONE_PATH = '/phone-pairing';

export enum SocketOrigin {
  Own = 'own',
  Tunneled = 'tunneled'
}

const ownOrigins = (port: number) => [`http://${HOST}:${port}`, `http://localhost:${port}`];

const ORIGINS: Record<SocketOrigin, (port: number) => (string | undefined)[]> = {
  [SocketOrigin.Own]: ownOrigins,
  [SocketOrigin.Tunneled]: (port) => [...ownOrigins(port), undefined]
};

const FRAMING: Record<SocketOrigin, Record<string, string>> = {
  [SocketOrigin.Own]: { 'content-security-policy': "frame-ancestors 'self'", 'x-frame-options': 'SAMEORIGIN' },
  [SocketOrigin.Tunneled]: { 'content-security-policy': "frame-ancestors 'self' https://oh.feega.app" }
};

const HOST_CHECKED = new Set([SocketOrigin.Own]);
const HTTP_FORBIDDEN = 403;
const PRIVATE_CHAT_VIEWS: ReadonlySet<string> = new Set([ToView.AiChat, ToView.AiChats, ToView.AiChange, ToView.AiEvent, ToView.AiState, ToView.AiQueue, ToView.AiImageData, ToView.MessageRefused, 'phone-ack']);

export type OwnRoute = (request: IncomingMessage, response: ServerResponse) => Promise<boolean>;

export type ServerWatch = { failed: (message: string, error: Error) => void; socketClosed: (code: number) => void };

const errorOf = (reason: unknown) => (reason instanceof Error ? reason : new Error(String(reason)));

async function answer(handle: (message: HostMessage) => unknown, message: HostMessage, failed: ServerWatch['failed']) {
  try {
    await handle(message);
  } catch (reason) {
    failed(message.kind, errorOf(reason));
  }
}

const PRINTED: ServerWatch = { failed: (message, error) => console.error(`feega: "${message}" failed: ${error.stack ?? error.message}`), socketClosed: () => undefined };

const allowedFrom = (origins: (string | undefined)[]) => (request: IncomingMessage) => origins.includes(request.headers.origin);

const parsed = (text: string): HostMessage | null => {
  try {
    return JSON.parse(text) as HostMessage;
  } catch {
    return null;
  }
};

export async function editorServer(webview: string, port: number, origin = SocketOrigin.Own, landing: Landing | null = null, phoneStorage: BookStorage = fileStorage(phoneBookPath()), watch: ServerWatch = PRINTED, place: Place = Place.Computer, elsewhere?: Elsewhere, door?: PeerDoor, own: OwnRoute | null = null): Promise<EditorServer> {
  const sockets = new Set<Peer>();
  const seats = new WeakMap<object, Known>();
  const chats = chatLedger();
  let localOrigin = '';
  const handlers: ((message: HostMessage) => unknown)[] = [];
  const early: HostMessage[] = [];

  const hear = (message: HostMessage) => {
    if (handlers.length === 0) {
      early.push(message);
      return;
    }
    void Promise.all(handlers.map((handle) => answer(handle, message, watch.failed))).then(() => receipt(editIdOf(message)));
  };

  const isOpen = (socket: Peer) => !('readyState' in socket) || (socket as unknown as WebSocket).readyState === WebSocket.OPEN;

  const isStalled = (socket: Peer) => 'bufferedAmount' in socket && (socket as unknown as WebSocket).bufferedAmount > MAX_WAITING_BYTES;

  const keptFor = (known: Known | undefined, text: string, kind: string): string | null => {
    if (!known || known.standing === Standing.Host) {
      return text;
    }
    if (known.standing === Standing.Unknown) {
      return null;
    }
    if (!PRIVATE_CHAT_VIEWS.has(kind)) {
      return text;
    }
    const standing = known.standing === Standing.Owner ? ShareStanding.Owner : visitorStanding(known.visitor, place);
    const seen = viewForVisitor(text, localOrigin, known.visitor, localOrigin, undefined, standing);
    if (seen.text === null) {
      return null;
    }
    if (standing !== ShareStanding.Owner) {
      return seen.text;
    }

    return chats.hears(known.visitor.userId, seen.text);
  };

  const broadcast = (text: string, kind: string) => {
    for (const socket of sockets) {
      if (!isOpen(socket)) {
        continue;
      }
      const kept = keptFor(seats.get(socket as unknown as object), text, kind);
      if (kept === null) {
        continue;
      }
      if (isStalled(socket)) {
        (socket as unknown as WebSocket).terminate();
        continue;
      }
      socket.send(kept);
    }
  };

  const receipt = (editId: string | null) => {
    if (editId !== null) {
      broadcast(JSON.stringify({ kind: EDIT_ANSWERED, editId } satisfies Receipt), EDIT_ANSWERED);
    }
  };

  const gate = editGate();
  let allowed: (request: IncomingMessage) => boolean = () => false;
  const phoneHost = phoneServer({ book: await openBook(phoneStorage), pairing: new Pairing(), adopt: (peer) => adopt(peer, undefined), elsewhere, address: lanAddress, addresses: lanAddresses, names: localNames, label: computerLabel });
  const phone = phoneRoutes(phoneHost, PHONE_PATH);

  const server = createServer(async (request, response) => {
    if (HOST_CHECKED.has(origin) && rejectsRequest({ method: request.method, upgrade: false, headers: request.headers }, bound)) {
      response.writeHead(HTTP_FORBIDDEN, feegaHeaders(FeegaServer.Editor)).end();
      return;
    }
    if (own && (await own(request, response))) {
      return;
    }
    if (landing && (await serveLanding(landing, webview, request, response, { origins: ownOrigins(bound), hosts: [`${HOST}:${bound}`, `localhost:${bound}`] }))) {
      return;
    }
    const path = new URL(request.url ?? '/', 'http://x').pathname;
    if (path.startsWith(PHONE_PATH) && (await phone.handle(request, response, allowed(request)))) {
      return;
    }
    const asset = editorAsset(path);
    if (asset) {
      const bytes = await readFile(join(webview, path)).catch(() => null);
      if (!bytes) {
        response.writeHead(HTTP_NOT_FOUND, { 'cache-control': NEVER_CACHED, ...feegaHeaders(FeegaServer.Editor) }).end();
        return;
      }
      response.writeHead(HTTP_OK, { 'content-type': asset.type, 'cache-control': asset.cache, ...feegaHeaders(FeegaServer.Editor) });
      response.end(bytes);
      return;
    }
    if (path !== '/') {
      response.writeHead(HTTP_NOT_FOUND, feegaHeaders(FeegaServer.Editor)).end();
      return;
    }
    const html = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: randomBytes(16).toString('base64'), theme: DARK, layout: bootLayout() });
    response.writeHead(HTTP_OK, { 'content-type': 'text/html; charset=utf-8', 'origin-agent-cluster': '?1', ...FRAMING[origin], ...feegaHeaders(FeegaServer.Editor) }).end(html);
  });

  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, HOST, resolve));
  const bound = (server.address() as { port: number }).port;
  localOrigin = `http://${HOST}:${bound}`;
  allowed = allowedFrom(ORIGINS[origin](bound));

  const atSocket = (request: IncomingMessage) => new URL(request.url ?? '/', 'http://x').pathname === SOCKET_PATH;
  const wss = new WebSocketServer({ server, verifyClient: ({ req }: { req: IncomingMessage }) => (atSocket(req) ? allowed(req) : opensDoor(req, door)) });
  let peers = 0;
  const admit = (socket: WebSocket) => {
    socket.on('close', () => door?.peers((peers -= 1)));
    door?.peers((peers += 1));
    adopt(seatedPeer(socket, door!), undefined);
  };
  const heard = (context: string | string[] | undefined, message: HostMessage): Authored | null => {
    const known = standingOf(context);
    if (known.standing === Standing.Owner) {
      const vetted = phoneSays(message as { kind?: unknown });

      return vetted ? ({ ...vetted, via: VIA_PHONE } as HostMessage) : null;
    }
    if (known.standing !== Standing.Visitor) {
      return known.standing === Standing.Host ? message : null;
    }
    const { visitor } = known;

    const standing = visitorStanding(visitor, place);

    return gate.check(visitor, message as { kind?: string }, standing).ok ? { ...message, by: authorOf(visitor, approverOf(standing)) } : null;
  };

  const adopt = (socket: Peer, context: string | string[] | undefined) => {
    const arrived = standingOf(context);
    seats.set(socket as unknown as object, arrived);
    sockets.add(socket);
    socket.on('close', () => {
      sockets.delete(socket);
      arrived.standing === Standing.Visitor && gate.release(arrived.visitor.userId);
    });
    socket.on('message', (data, isBinary) => {
      const message = isBinary ? null : parsed(String(data));
      const accepted = message && heard(context, message);
      accepted && hear(accepted);
      message && !accepted && arrived.standing === Standing.Owner && socket.send(JSON.stringify({ kind: 'message-refused', of: String(message.kind) }));
    });
  };

  wss.on('connection', (socket, request) => {
    socket.on('error', () => undefined);
    if (request.url === PEER_PATH) {
      admit(socket);

      return;
    }
    socket.on('close', watch.socketClosed);
    adopt(socket as unknown as Peer, request.headers[CONTEXT_HEADER]);
  });
  const phoneStarting = phoneHost.start().catch((reason) => console.error(`feega: phone host failed: ${errorOf(reason).message}`));

  const transport: Transport = {
    send: (message: ViewMessage) => {
      const text = JSON.stringify(message);
      broadcast(text, String((message as { kind?: unknown }).kind ?? ''));
    },
    receive: (handle) => {
      handlers.push(handle);
      early.splice(0).forEach(hear);
    }
  };

  const close = async () => {
    await phoneStarting;
    await phone.close();
    await new Promise<void>((resolve) => {
      sockets.forEach((socket) => socket.terminate());
      wss.close();
      server.close(() => resolve());
      server.closeAllConnections();
    });
  };

  return { url: `http://${HOST}:${bound}/`, transport, close };
}
