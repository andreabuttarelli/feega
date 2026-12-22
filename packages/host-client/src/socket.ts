import type { HostLink, Wire } from './client';

export type SocketLike = {
  send(data: string): void;
  close(): void;
  addEventListener(type: string, handle: (event: any) => void): void;
};

export type SocketTarget = { url: string; headers?: Record<string, string> };

export type OpenSocket = (target: SocketTarget) => SocketLike;

const SECURE_TO_SOCKET: Record<string, string> = { 'https:': 'wss:', 'http:': 'ws:' };
const SOCKET_PATH = '/feega-host';
const NO_COOKIE = 'The relay did not accept the ticket.';
const NOT_OPEN = 'The computer did not accept the connection.';
export const OPEN_TIMEOUT_MS = 8000;

export type Reply = { headers: { get(name: string): string | null } };

export type Fetch = (url: string, init: { method: string; redirect: 'manual' }) => Promise<Reply>;

export async function targetOf(authUrl: string, fetcher: Fetch): Promise<SocketTarget> {
  const reply = await fetcher(authUrl, { method: 'GET', redirect: 'manual' });
  const cookie = reply.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) {
    throw new Error(NO_COOKIE);
  }

  const origin = new URL(authUrl);

  return { url: `${SECURE_TO_SOCKET[origin.protocol]}//${origin.host}${SOCKET_PATH}`, headers: { cookie } };
}

function parsed(raw: unknown): Wire | null {
  try {
    const message = JSON.parse(String(raw));

    return typeof message?.kind === 'string' ? message : null;
  } catch {
    return null;
  }
}

export function connect(target: SocketTarget, open: OpenSocket, timeoutMs: number = OPEN_TIMEOUT_MS): Promise<HostLink> {
  return new Promise((resolve, reject) => {
    const socket = open(target);
    const listeners = new Set<(message: Wire) => void>();
    const closers = new Set<() => void>();
    const timer = setTimeout(() => (socket.close(), reject(new Error(NOT_OPEN))), timeoutMs);

    socket.addEventListener('message', (event) => {
      const message = parsed(event.data);
      if (message) {
        listeners.forEach((listen) => listen(message));
      }
    });
    socket.addEventListener('close', () => {
      clearTimeout(timer);
      closers.forEach((lost) => lost());
      reject(new Error(NOT_OPEN));
    });
    socket.addEventListener('error', () => socket.close());
    socket.addEventListener('open', () => {
      clearTimeout(timer);
      resolve({
        send: (message) => socket.send(JSON.stringify(message)),
        listen: (handle) => (listeners.add(handle), () => listeners.delete(handle)),
        closed: (handle) => (closers.add(handle), () => closers.delete(handle)),
        close: () => socket.close()
      });
    });
  });
}
