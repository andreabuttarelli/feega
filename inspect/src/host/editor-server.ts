import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { rejectsRequest } from './local-guard';
import { WebSocketServer, type WebSocket } from 'ws';
import { SOCKET_PATH, type Authored, type HostMessage, type ViewMessage } from '../messages';
import { EDIT_ANSWERED, editIdOf, type Receipt } from '../edit-receipts';
import type { Transport } from './platform';
import { FeegaServer, feegaHeaders } from './feega-server';
import { panelHtml, type PanelTheme } from './panel-html';
import { authorOf } from './content/content-role';
import { editGate } from './share/gate';
import { Place, standingOf as visitorStanding } from './share/standing';
import { serveLanding, type Landing } from './landing-server';
import { CONTEXT_HEADER, Standing, standingOf } from './share/visitor-registry';
import { fileStorage, openBook, phoneBookPath, type BookStorage } from './phone/device-book';
import { Pairing } from './phone/pairing';
import type { Peer } from './phone/phone-session';
import { phoneSays, VIA_PHONE } from './phone/phone-standing';
import { computerLabel, lanAddress, lanAddresses, localNames, phoneServer } from './phone/phone-server';
import { phoneRoutes } from './phone/phone-routes';

const HOST = '127.0.0.1';
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const ASSETS: Record<string, string> = { '/panel.js': 'text/javascript', '/panel.css': 'text/css' };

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
  [SocketOrigin.Own]: { 'content-security-policy': "frame-ancestors 'none'", 'x-frame-options': 'DENY' },
  [SocketOrigin.Tunneled]: { 'content-security-policy': "frame-ancestors 'self' https://oh.feega.app" }
};

const HOST_CHECKED = new Set([SocketOrigin.Own]);
const HTTP_FORBIDDEN = 403;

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

export async function editorServer(webview: string, port: number, origin = SocketOrigin.Own, landing: Landing | null = null, phoneStorage: BookStorage = fileStorage(phoneBookPath()), watch: ServerWatch = PRINTED, place: Place = Place.Computer, own: OwnRoute | null = null): Promise<EditorServer> {
  const sockets = new Set<Peer>();
  const handlers: ((message: HostMessage) => unknown)[] = [];
  const early: HostMessage[] = [];

  const hear = (message: HostMessage) => {
    if (handlers.length === 0) {
      early.push(message);
      return;
    }
    void Promise.all(handlers.map((handle) => answer(handle, message, watch.failed))).then(() => receipt(editIdOf(message)));
  };

  const receipt = (editId: string | null) => {
    if (editId !== null) {
      const text = JSON.stringify({ kind: EDIT_ANSWERED, editId } satisfies Receipt);
      sockets.forEach((socket) => socket.send(text));
    }
  };

  const gate = editGate();
  let allowed: (request: IncomingMessage) => boolean = () => false;
  const phoneHost = phoneServer({ book: await openBook(phoneStorage), pairing: new Pairing(), adopt: (peer) => adopt(peer, undefined), address: lanAddress, addresses: lanAddresses, names: localNames, label: computerLabel });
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
    const type = ASSETS[path];
    if (type) {
      const bytes = await readFile(join(webview, path)).catch(() => null);
      if (!bytes) {
        response.writeHead(HTTP_NOT_FOUND, feegaHeaders(FeegaServer.Editor)).end();
        return;
      }
      response.writeHead(HTTP_OK, { 'content-type': type, 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Editor) });
      response.end(bytes);
      return;
    }
    if (path !== '/') {
      response.writeHead(HTTP_NOT_FOUND, feegaHeaders(FeegaServer.Editor)).end();
      return;
    }
    const html = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: randomBytes(16).toString('base64'), theme: DARK });
    response.writeHead(HTTP_OK, { 'content-type': 'text/html; charset=utf-8', 'origin-agent-cluster': '?1', ...FRAMING[origin], ...feegaHeaders(FeegaServer.Editor) }).end(html);
  });

  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, HOST, resolve));
  const bound = (server.address() as { port: number }).port;
  allowed = allowedFrom(ORIGINS[origin](bound));

  const wss = new WebSocketServer({ server, path: SOCKET_PATH, verifyClient: ({ req }: { req: IncomingMessage }) => allowed(req) });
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

    return gate.check(visitor, message as { kind?: string }, visitorStanding(visitor, place)).ok ? { ...message, by: authorOf(visitor) } : null;
  };

  const adopt = (socket: Peer, context: string | string[] | undefined) => {
    const arrived = standingOf(context);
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
    socket.on('close', watch.socketClosed);
    adopt(socket as unknown as Peer, request.headers[CONTEXT_HEADER]);
  });
  await phoneHost.start().catch(() => undefined);

  const transport: Transport = {
    send: (message: ViewMessage) => sockets.forEach((socket) => socket.send(JSON.stringify(message))),
    receive: (handle) => {
      handlers.push(handle);
      early.splice(0).forEach(hear);
    }
  };

  const close = async () => {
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
