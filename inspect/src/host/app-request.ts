/// <reference path="./undici-parts.d.ts" />
import { request as httpRequest, type IncomingHttpHeaders, type IncomingMessage, type OutgoingHttpHeaders } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { Readable } from 'node:stream';
import type { Dispatcher } from 'undici';

export type AppReply = Readable & { statusCode?: number; headers: IncomingHttpHeaders };

type Question = { target: URL; path: string; method: string; headers: OutgoingHttpHeaders; body: Readable | null; gone: AbortSignal; onReply: (reply: AppReply) => void; onError: (error: Error) => void };

export const readsAhead = 'bun' in process.versions;

const HTTPS_PORT = 443;
const HTTP_PORT = 80;
const NO_LIMIT = 0;
const OF_ONE_HOP = new Set(['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'expect']);
const LIST = 'set-cookie';

export const portOf = (target: URL) => Number(target.port) || (target.protocol === 'https:' ? HTTPS_PORT : HTTP_PORT);

function askWithNode({ target, path, method, headers, body, gone, onReply, onError }: Question) {
  const request = target.protocol === 'https:' ? httpsRequest : httpRequest;
  const upstream = request({ host: target.hostname, port: portOf(target), path, method, headers, signal: gone }, onReply);
  upstream.on('error', (error) => gone.aborted || onError(error));
  body ? body.pipe(upstream) : upstream.end();
}

async function pacedClient() {
  const [{ default: Agent }, { default: request }] = await Promise.all([import('undici/lib/dispatcher/agent.js'), import('undici/lib/api/api-request.js')]);
  const agent = new Agent({ headersTimeout: NO_LIMIT, bodyTimeout: NO_LIMIT });

  return (options: Dispatcher.RequestOptions) => request.call(agent, options);
}

let client: ReturnType<typeof pacedClient> | null = null;

const passedOn = (headers: OutgoingHttpHeaders) => Object.entries(headers).filter(([name, value]) => value !== undefined && !OF_ONE_HOP.has(name)) as [string, string | string[]][];

const asNodeGives = (headers: IncomingHttpHeaders): IncomingHttpHeaders => Object.fromEntries(passedOn(headers).map(([name, value]) => [name, name === LIST ? [value ?? []].flat() : Array.isArray(value) ? value.join(', ') : value]));

export const bodyOf = (page: IncomingMessage) => (Number(page.headers['content-length']) > 0 || page.headers['transfer-encoding'] !== undefined ? page : null);

async function askPaced({ target, path, method, headers, body, gone, onReply, onError }: Question) {
  try {
    const ask = await (client ??= pacedClient());
    const reply = await ask({ origin: target.origin, path, method: method as Dispatcher.HttpMethod, headers: Object.fromEntries(passedOn(headers)), body, signal: gone });
    onReply(Object.assign(reply.body, { statusCode: reply.statusCode, headers: asNodeGives(reply.headers) }));
  } catch (error) {
    gone.aborted || onError(error as Error);
  }
}

export const askApp = (question: Question) => void (readsAhead ? askPaced(question) : askWithNode(question));
