import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { SignInProvider } from '../messages';
import { accountOfBody, type Account } from './account';

export const APP_URL = 'https://oh.feega.app';
export const SIGN_IN_TIMEOUT_MS = 5 * 60_000;

const LOOPBACK_V4 = '127.0.0.1';
const LOOPBACK_V6 = '::1';
const WWW_PREFIX = 'www.';
const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const CALLBACK_PATH = '/callback';
const EXCHANGE_PATH = '/api/v1/cli/exchange';
const VERIFIER_BYTES = 32;
const LOOPBACK_BASE = 'http://127.0.0.1';
const HTTP_NOT_FOUND = 404;

export enum SignInClient {
  Extension = 'app.',
  Desktop = 'desktop.'
}

export enum SignInEnd {
  Done = 'done',
  Timeout = 'timeout',
  Cancelled = 'cancelled'
}

export type SignInOutcome = { end: SignInEnd.Done; account: Account } | { end: SignInEnd.Timeout | SignInEnd.Cancelled };

export type SignInDeps = {
  appUrl?: string;
  openBrowser: (url: string) => unknown;
  signal: AbortSignal;
  timeoutMs?: number;
  client?: SignInClient;
  provider?: SignInProvider;
  newState?: () => string;
  send?: typeof fetch;
};

const readBody = async (req: IncomingMessage): Promise<Record<string, unknown>> => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return {};
  }
};

const pending = new Map<string, (body: Record<string, unknown>) => boolean>();

export function signInFromUri(query: string): boolean {
  const body = Object.fromEntries(new URLSearchParams(query));
  const accept = pending.get(String(body.state));
  return accept ? accept(body) : false;
}

const originsOf = (appUrl: string): string[] => {
  const url = new URL(appUrl);
  const www = new URL(url.origin);
  www.hostname = `${WWW_PREFIX}${url.hostname}`;
  return [url.origin, www.origin];
};

const page = (title: string, message: string) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font-family:system-ui,sans-serif;background:#000;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0"><main style="max-width:420px;padding:24px"><h1 style="font-weight:600;letter-spacing:-0.04em">${title}</h1><p style="color:#bbb">${message}</p></main></body></html>`;

const DONE_PAGE = page('Signed in to Feega', 'You can close this tab and go back to where you started.');
const FAILED_PAGE = page('Sign-in failed', 'Close this tab and start the sign-in again.');

const replyPage = (res: ServerResponse, status: number, html: string) => {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  res.end(html);
};

const reply = (res: ServerResponse, status: number, origin: string, text = '') => {
  res.writeHead(status, {
    vary: 'Origin',
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'Content-Type',
    'access-control-allow-private-network': 'true'
  });
  res.end(text);
};

export async function signIn({ appUrl = APP_URL, openBrowser, signal, timeoutMs = SIGN_IN_TIMEOUT_MS, client = SignInClient.Extension, provider, newState = () => `${client}${randomUUID()}`, send = fetch }: SignInDeps): Promise<SignInOutcome> {
  const verifier = randomBytes(VERIFIER_BYTES).toString('base64url');
  const state = `${newState()}.${createHash('sha256').update(verifier).digest('base64url')}`;
  const origins = originsOf(appUrl);
  const accepted = Promise.withResolvers<Account>();

  const originOf = (req: IncomingMessage) => origins.find((o) => o === req.headers.origin) ?? origins[0];

  const exchanged = async (code: string): Promise<Account | null> => {
    try {
      const reply = await send(new URL(EXCHANGE_PATH, appUrl).toString(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, verifier }) });
      const body = reply.ok ? ((await reply.json()) as Record<string, unknown>) : null;

      return body ? accountOfBody(body) : null;
    } catch {
      return null;
    }
  };

  const onCallback = async (req: IncomingMessage, res: ServerResponse) => {
    const query = new URL(req.url ?? '', LOOPBACK_BASE).searchParams;
    const code = query.get('code');
    const account = code && query.get('state') === state ? await exchanged(code) : null;
    if (!account) {
      return replyPage(res, HTTP_BAD_REQUEST, FAILED_PAGE);
    }
    replyPage(res, HTTP_OK, DONE_PAGE);
    accepted.resolve(account);
  };

  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method === 'GET' && new URL(req.url ?? '', LOOPBACK_BASE).pathname === CALLBACK_PATH) {
      return onCallback(req, res);
    }
    const origin = originOf(req);
    if (req.method === 'OPTIONS') {
      return reply(res, HTTP_NO_CONTENT, origin);
    }
    if (req.method !== 'POST' || req.url !== '/session') {
      return reply(res, HTTP_NOT_FOUND, origin);
    }
    const body = await readBody(req);
    const account = body.state === state ? accountOfBody(body) : null;
    if (!account) {
      return reply(res, HTTP_BAD_REQUEST, origin, 'Invalid session');
    }
    reply(res, HTTP_OK, origin, 'OK');
    accepted.resolve(account);
  };

  const server = createServer(handler);
  const serverV6 = createServer(handler);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, LOOPBACK_V4, resolve);
  });

  const port = (server.address() as { port: number }).port;
  const listeningV6 = await new Promise<boolean>((resolve) => {
    serverV6.once('error', () => resolve(false));
    serverV6.listen(port, LOOPBACK_V6, () => resolve(true));
  });
  pending.set(state, (body) => {
    const account = accountOfBody(body);
    if (account) {
      accepted.resolve(account);
    }
    return account !== null;
  });
  const callback = new URL('/cli/callback', appUrl);
  callback.search = new URLSearchParams({ cli_port: String(port), cli_state: state, ...(provider ? { provider } : {}) }).toString();

  const ended = Promise.withResolvers<SignInOutcome>();
  const timer = setTimeout(() => ended.resolve({ end: SignInEnd.Timeout }), timeoutMs);
  const onAbort = () => ended.resolve({ end: SignInEnd.Cancelled });
  signal.addEventListener('abort', onAbort, { once: true });
  void accepted.promise.then((account) => ended.resolve({ end: SignInEnd.Done, account }));
  if (signal.aborted) {
    onAbort();
  } else {
    await openBrowser(callback.toString());
  }

  try {
    return await ended.promise;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
    pending.delete(state);
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (listeningV6) {
      serverV6.closeAllConnections();
      await new Promise<void>((resolve) => serverV6.close(() => resolve()));
    }
  }
}
