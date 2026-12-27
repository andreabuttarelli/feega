import type { IncomingHttpHeaders } from 'node:http';
import { PassThrough } from 'node:stream';
import { SET_COOKIE_SEPARATOR, type Headers, type ReqHead } from '../../../../packages/share-protocol/src/frame';
import { VISITOR_HEADER } from '../../../../packages/share-protocol/src/visitor';
import { askApp, type AppReply } from '../app-request';
import { SHARE_LANE } from '../feega-server';
import { Target } from './routes';

const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'host', 'content-length']);

export type LocalOrigins = { editor: URL; app: () => URL | null };

export const originOf = (url: URL) => url.origin;

export function localHeaders(headers: Headers, local: URL, visitorOrigin: string, target: Target): Headers {
  const out: Headers = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (HOP_BY_HOP.has(lower) || (target === Target.App && lower === VISITOR_HEADER)) {
      continue;
    }
    out[lower] = lower === 'origin' || lower === 'referer' ? value.split(visitorOrigin).join(originOf(local)) : value;
  }
  return { ...out, host: local.host, ...(target === Target.App && { [SHARE_LANE]: '1' }) };
}

export function replyHeaders(headers: IncomingHttpHeaders): Headers {
  const out: Headers = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined || HOP_BY_HOP.has(name)) {
      continue;
    }
    out[name] = Array.isArray(value) ? value.join(name === 'set-cookie' ? SET_COOKIE_SEPARATOR : ', ') : value;
  }
  return out;
}

export type LocalReply = {
  head: (status: number, headers: Headers) => void;
  body: (bytes: Uint8Array) => void;
  room: () => Promise<void>;
  end: () => void;
  fail: (message: string) => void;
};

const BODILESS = new Set(['GET', 'HEAD']);

async function answer(response: AppReply, reply: LocalReply) {
  reply.head(response.statusCode ?? 502, replyHeaders(response.headers));
  try {
    for await (const chunk of response) {
      reply.body(chunk);
      await reply.room();
    }
    reply.end();
  } catch (error) {
    reply.fail((error as Error).message);
  }
}

export function localRequest(base: URL, head: ReqHead, headers: Headers, reply: LocalReply) {
  const body = new PassThrough();
  const gone = new AbortController();
  askApp({ target: base, path: head.path, method: head.method, headers, body: BODILESS.has(head.method) ? null : body, gone: gone.signal, onReply: (response) => void answer(response, reply), onError: (error) => reply.fail(error.message) });

  return { body, abort: () => gone.abort() };
}
