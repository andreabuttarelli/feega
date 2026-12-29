import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { whenGone } from '../body-relay';

export type GatewayAccess = { url: string; token: string };

export type RelayDeps = {
  gateway: () => Promise<GatewayAccess | null>;
  send?: typeof fetch;
};

export type RelayLease = { url: string; secret: string };

export type Relay = {
  lease: (chat: string) => Promise<RelayLease>;
  mark: (chat: string, runId: string | undefined) => void;
  end: (chat: string) => void;
  close: () => void;
};

const LOOPBACK = '127.0.0.1';
const SECRET_BYTES = 32;
const MAX_BODY_BYTES = 32 * 1024 * 1024;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;
const HTTP_TOO_LARGE = 413;
const HTTP_BAD_GATEWAY = 502;
const ALLOWED_PATHS = ['/v1/messages', '/v1/messages/count_tokens', '/v1/chat/completions'];
export const RUN_HEADER = 'x-feega-run';
const PASSED_HEADERS = ['anthropic-version', 'anthropic-beta', 'content-type', 'accept'];
const NOT_REPLAYED = ['content-length', 'content-encoding', 'transfer-encoding', 'connection'];
const SIGN_IN_MESSAGE = 'Sign in to Feega to use Feega credits.';

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

const sameSecret = (given: string, expected: string): boolean => timingSafeEqual(digest(given), digest(expected));

const bearer = (header: string | undefined): string => (header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '');

const refuse = (res: ServerResponse, status: number, message: string) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message } }));
};

const bodyOf = async (req: IncomingMessage): Promise<Buffer | null> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) {
      return null;
    }
    chunks.push(chunk as Buffer);
  }

  return Buffer.concat(chunks);
};

export function creditsRelay({ gateway, send = fetch }: RelayDeps): Relay {
  const secrets = new Map<string, string>();
  const runs = new Map<string, string>();
  let server: Server | null = null;
  let starting: Promise<number> | null = null;

  const holderOf = (header: string | undefined): string | null => {
    const given = bearer(header);

    return [...secrets].find(([, secret]) => given !== '' && sameSecret(given, secret))?.[0] ?? null;
  };

  const hostOk = (host: string | undefined, port: number): boolean => host === `${LOOPBACK}:${port}` || host === `localhost:${port}`;

  const forward = async (req: IncomingMessage, res: ServerResponse, port: number) => {
    const chat = hostOk(req.headers.host, port) ? holderOf(req.headers.authorization) : null;
    if (chat === null) {
      return refuse(res, HTTP_UNAUTHORIZED, 'Not allowed.');
    }
    const path = (req.url ?? '').split('?')[0];
    if (!ALLOWED_PATHS.includes(path)) {
      return refuse(res, HTTP_NOT_FOUND, 'Not found.');
    }
    if (req.method !== 'POST') {
      return refuse(res, HTTP_METHOD_NOT_ALLOWED, 'Use POST.');
    }
    const body = await bodyOf(req);
    if (!body) {
      return refuse(res, HTTP_TOO_LARGE, 'Request too large.');
    }
    const access = await gateway().catch(() => null);
    if (!access) {
      return refuse(res, HTTP_UNAUTHORIZED, SIGN_IN_MESSAGE);
    }

    const headers = new Headers();
    PASSED_HEADERS.forEach((name) => {
      const value = req.headers[name];
      if (typeof value === 'string') {
        headers.set(name, value);
      }
    });
    headers.set('authorization', `Bearer ${access.token}`);
    const runId = runs.get(chat);
    if (runId) {
      headers.set(RUN_HEADER, runId);
    }

    const abort = new AbortController();
    whenGone(res, () => abort.abort());

    const reply = await send(`${access.url}${path}`, { method: 'POST', headers, body: body as unknown as BodyInit, signal: abort.signal }).catch(() => null);
    if (!reply) {
      return refuse(res, HTTP_BAD_GATEWAY, 'Could not reach Feega.');
    }

    const out: Record<string, string> = {};
    reply.headers.forEach((value, name) => !NOT_REPLAYED.includes(name) && (out[name] = value));
    res.writeHead(reply.status, out);
    if (!reply.body) {
      return res.end();
    }
    Readable.fromWeb(reply.body as never).on('error', () => res.destroy()).pipe(res);
  };

  const start = (): Promise<number> => {
    starting ??= new Promise<number>((resolve, reject) => {
      const made = createServer((req, res) => {
        void forward(req, res, (made.address() as AddressInfo).port).catch(() => (res.headersSent ? res.destroy() : refuse(res, HTTP_BAD_GATEWAY, 'Relay failed.')));
      });
      made.on('error', reject);
      made.listen(0, LOOPBACK, () => {
        server = made;
        resolve((made.address() as AddressInfo).port);
      });
    });

    return starting;
  };

  return {
    mark: (chat, runId) => void (runId ? runs.set(chat, runId) : runs.delete(chat)),
    lease: async (chat) => {
      const port = await start();
      const secret = secrets.get(chat) ?? randomBytes(SECRET_BYTES).toString('hex');
      secrets.set(chat, secret);

      return { url: `http://${LOOPBACK}:${port}`, secret };
    },
    end: (chat) => {
      secrets.delete(chat);
      runs.delete(chat);
    },
    close: () => {
      secrets.clear();
      runs.clear();
      server?.close();
      server?.closeAllConnections();
      server = null;
      starting = null;
    }
  };
}
