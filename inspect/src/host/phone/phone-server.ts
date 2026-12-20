import { createServer, type IncomingMessage, type Server } from 'node:http';
import { networkInterfaces } from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Pairing } from './pairing';

export const PHONE_SOCKET_PATH = '/phone';
const ALL_INTERFACES = '0.0.0.0';
const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_UNAUTHORIZED = 401;
const PAIR_CORS = { 'access-control-allow-origin': '*' };
const HTTP_NOT_FOUND = 404;
const NO_NETWORK = 'This computer has no network address a phone can reach.';

export type PairingOffer = { host: string; port: number; token: string };

export type PhoneServer = {
  enable: () => Promise<PairingOffer>;
  disable: () => Promise<void>;
  offer: () => PairingOffer | null;
};

export type PhonePorts = { pairing: Pairing; adopt: (socket: WebSocket) => void; address: () => string | null };

export const lanAddress = (): string | null => {
  const rows = Object.values(networkInterfaces()).flatMap((list) => list ?? []);
  const found = rows.find((row) => row.family === 'IPv4' && !row.internal);

  return found?.address ?? null;
};

const bodyOf = async (request: IncomingMessage): Promise<{ token?: string }> => {
  const parts: Buffer[] = [];
  for await (const part of request) {
    parts.push(part as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    return {};
  }
};

export function phoneServer(ports: PhonePorts): PhoneServer {
  let server: Server | null = null;
  let wss: WebSocketServer | null = null;
  let current: PairingOffer | null = null;

  const handle = async (request: IncomingMessage, response: import('node:http').ServerResponse) => {
    const path = new URL(request.url ?? '/', 'http://x').pathname;
    if (path === '/pair' && request.method === 'OPTIONS') {
      response.writeHead(HTTP_NO_CONTENT, { ...PAIR_CORS, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }).end();
      return;
    }

    if (request.method !== 'POST' || path !== '/pair') {
      response.writeHead(HTTP_NOT_FOUND).end();
      return;
    }

    const { token } = await bodyOf(request);
    const session = typeof token === 'string' ? ports.pairing.redeem(token) : null;
    if (!session) {
      response.writeHead(HTTP_UNAUTHORIZED, PAIR_CORS).end();
      return;
    }

    response.writeHead(HTTP_OK, { ...PAIR_CORS, 'content-type': 'application/json' }).end(JSON.stringify({ session }));
  };

  const enable = async (): Promise<PairingOffer> => {
    const host = ports.address();
    if (!host) {
      throw new Error(NO_NETWORK);
    }

    const token = ports.pairing.enable();
    const http = createServer((request, response) => void handle(request, response));
    await new Promise<void>((resolve, reject) => http.once('error', reject).listen(0, ALL_INTERFACES, resolve));

    const sockets = new WebSocketServer({
      server: http,
      path: PHONE_SOCKET_PATH,
      verifyClient: ({ req }: { req: IncomingMessage }) => ports.pairing.admits(new URL(req.url ?? '/', 'http://x').searchParams.get('session') ?? '')
    });
    sockets.on('connection', (socket) => ports.adopt(socket));

    server = http;
    wss = sockets;
    current = { host, port: (http.address() as { port: number }).port, token };

    return current;
  };

  const disable = async (): Promise<void> => {
    ports.pairing.disable();
    wss?.clients.forEach((socket) => socket.terminate());
    wss?.close();
    const closing = server;
    server = null;
    wss = null;
    current = null;
    if (!closing) {
      return;
    }

    await new Promise<void>((resolve) => {
      closing.close(() => resolve());
      closing.closeAllConnections();
    });
  };

  return { enable, disable, offer: () => current };
}
