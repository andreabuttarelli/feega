import { createServer, type IncomingMessage, type Server } from 'node:http';
import { hostname, networkInterfaces } from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import { sealedWire } from '../share/sealed-wire';
import type { Device, DeviceBook } from './device-book';
import { PAIRING_TTL_MS, type Pairing } from './pairing';
import { PhoneSession, SessionKind, type Peer } from './phone-session';
import { Challenges } from './proof';
import { phoneRequestRefused } from './request-guard';

export const PHONE_SOCKET_PATH = '/phone';
export const DEFAULT_PHONE_PORT = 47633;
const ALL_INTERFACES = '0.0.0.0';
const HTTP_NOT_FOUND = 404;
const HTTP_FORBIDDEN = 403;
const MAX_PAYLOAD = 1_048_576;
const AUTH_WINDOW_MS = 10_000;
const MAX_UNPROVEN = 8;
const CLOSE_AFTER_REFUSAL_MS = 250;
const SOCKET_OPEN = 1;
const ADDRESS_IN_USE = 'EADDRINUSE';
const NO_NETWORK = 'This computer has no network address a phone can reach.';
const MDNS_SUFFIX = '.local';

export type PairingOffer = { host: string; port: number; token: string; hostKey: string; hostId: string; local: string; label: string };

export type PhoneServer = {
  start: () => Promise<void>;
  openPairing: () => Promise<PairingOffer>;
  closePairing: () => Promise<void>;
  offer: () => PairingOffer | null;
  devices: () => Device[];
  remove: (id: string) => Promise<void>;
  close: () => Promise<void>;
};

import type { Elsewhere } from './elsewhere';

export type PhonePorts = {
  book: DeviceBook;
  pairing: Pairing;
  adopt: (peer: Peer) => void;
  address: () => string | null;
  addresses?: () => string[];
  names?: () => string[];
  label?: () => string;
  elsewhere?: Elsewhere;
};

const lanRows = () => Object.values(networkInterfaces()).flatMap((list) => list ?? []).filter((row) => row.family === 'IPv4' && !row.internal);

export const lanAddress = (): string | null => lanRows()[0]?.address ?? null;

export const lanAddresses = (): string[] => lanRows().map((row) => row.address);

const bareName = (): string => hostname().replace(/\.local$/i, '');

export const localNames = (): string[] => [bareName(), `${bareName()}${MDNS_SUFFIX}`];

export const computerLabel = (): string => bareName();

const modeOf = (request: IncomingMessage): { kind: SessionKind; deviceId: string } => {
  const query = new URL(request.url ?? '/', 'http://x').searchParams;

  return query.get('enroll') === '1' ? { kind: SessionKind.Enroll, deviceId: '' } : { kind: SessionKind.Device, deviceId: query.get('device') ?? '' };
};

export function phoneServer(ports: PhonePorts): PhoneServer {
  const addresses = ports.addresses ?? (() => (ports.address() ? [ports.address() as string] : []));
  const names = ports.names ?? localNames;
  const label = ports.label ?? computerLabel;
  const challenges = new Challenges();
  const sessions = new Set<PhoneSession>();
  let unproven = 0;
  let server: Server | null = null;
  let wss: WebSocketServer | null = null;
  let token: string | null = null;
  let bound = 0;
  let expiry: NodeJS.Timeout | null = null;

  const where = () => ({ addresses: addresses(), port: bound, label: label(), local: names().at(-1) ?? '' });

  const serve = (socket: WebSocket, request: IncomingMessage) => {
    const wire = sealedWire({ identity: ports.book.hostKey, hostId: ports.book.hostId });
    const send = (text: string) => socket.readyState === SOCKET_OPEN && socket.send(text);
    const session: PhoneSession = new PhoneSession(
      { book: ports.book, pairing: ports.pairing, challenges, where, adopt: ports.adopt, elsewhere: ports.elsewhere, refuse: (kind) => console.warn(`feega: phone message refused: ${kind}`) },
      modeOf(request),
      { say: (text) => wire.toVisitor(text, send), close: () => void setTimeout(() => socket.close(), CLOSE_AFTER_REFUSAL_MS) }
    );
    const tooSlow = setTimeout(() => !session.isOpen() && socket.terminate(), AUTH_WINDOW_MS);
    let queue: Promise<void> = Promise.resolve();
    let counted = true;
    unproven += 1;
    const proven = () => counted && session.isOpen() && ((counted = false), (unproven -= 1));

    sessions.add(session);
    session.start();
    socket.on('message', (data, isBinary) => {
      if (isBinary) {
        return;
      }

      queue = queue.then(() =>
        wire.fromVisitor(String(data), send, async (plain) => {
          try {
            await session.receive(JSON.parse(plain));
          } catch {
            return;
          }
          proven();
        })
      );
    });
    socket.on('close', () => {
      clearTimeout(tooSlow);
      counted && (unproven -= 1);
      sessions.delete(session);
      session.end();
    });
  };

  const admits = (request: IncomingMessage): boolean => {
    if (phoneRequestRefused({ host: request.headers.host, origin: request.headers.origin }, bound, names())) {
      return false;
    }

    return unproven < MAX_UNPROVEN && (modeOf(request).kind === SessionKind.Device || ports.pairing.isOpen());
  };

  const listen = async (port: number): Promise<Server> => {
    const http = createServer((_request, response) => response.writeHead(HTTP_NOT_FOUND).end());
    await new Promise<void>((resolve, reject) => http.once('error', reject).listen(port, ALL_INTERFACES, resolve));

    return http;
  };

  const ensureListening = async (): Promise<void> => {
    if (server) {
      return;
    }

    if (!addresses().length) {
      throw new Error(NO_NETWORK);
    }

    const http = await listen(ports.book.port ?? DEFAULT_PHONE_PORT).catch(async (error: NodeJS.ErrnoException) => {
      if (error.code !== ADDRESS_IN_USE) {
        throw error;
      }

      return listen(0);
    });
    bound = (http.address() as { port: number }).port;
    ports.book.port !== bound && ports.book.setPort(bound);
    wss = new WebSocketServer({ server: http, path: PHONE_SOCKET_PATH, maxPayload: MAX_PAYLOAD, verifyClient: ({ req }: { req: IncomingMessage }, done: (ok: boolean, code?: number) => void) => done(admits(req), HTTP_FORBIDDEN) });
    wss.on('connection', serve);
    server = http;
  };

  const stopListening = async (): Promise<void> => {
    const closing = server;
    const sockets = wss;
    server = null;
    wss = null;
    sockets?.clients.forEach((socket) => socket.terminate());
    sockets?.close();
    if (!closing) {
      return;
    }

    await new Promise<void>((resolve) => {
      closing.close(() => resolve());
      closing.closeAllConnections();
    });
  };

  const closeIfExpired = async () => {
    if (ports.pairing.isOpen()) {
      return;
    }

    token = null;
    idle() && (await stopListening());
  };

  const idle = (): boolean => !ports.pairing.isOpen() && ports.book.devices().length === 0;

  ports.book.onRemoved((id) => {
    sessions.forEach((session) => session.deviceId === id && session.revoke());
  });

  return {
    start: async () => {
      ports.book.devices().length && (await ensureListening());
    },
    openPairing: async () => {
      await ensureListening();
      token = ports.pairing.open();
      expiry && clearTimeout(expiry);
      expiry = setTimeout(() => void closeIfExpired(), PAIRING_TTL_MS + CLOSE_AFTER_REFUSAL_MS);
      expiry.unref();

      return offerOf() as PairingOffer;
    },
    closePairing: async () => {
      ports.pairing.close();
      token = null;
      idle() && (await stopListening());
    },
    offer: () => offerOf(),
    devices: () => ports.book.devices(),
    remove: async (id) => {
      ports.book.remove(id);
      if (idle()) {
        await new Promise((resolve) => setTimeout(resolve, CLOSE_AFTER_REFUSAL_MS * 2));
        idle() && (await stopListening());
      }
    },
    close: async () => {
      ports.pairing.close();
      sessions.forEach((session) => session.end());
      await stopListening();
    }
  };

  function offerOf(): PairingOffer | null {
    const host = addresses()[0];
    if (!server || !token || !ports.pairing.isOpen() || !host) {
      return null;
    }

    return { host, port: bound, token, hostKey: ports.book.hostKey.publicKey, hostId: ports.book.hostId, local: names().at(-1) ?? host, label: label() };
  }
}
