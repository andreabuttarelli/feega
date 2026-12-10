import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { FeegaServer, feegaHeaders } from './feega-server';

export type LandingCall = { method: string; path: string; body: unknown };

export type LandingReply = { status: number; body: unknown };

export type Landing = {
  shown: () => boolean;
  html: () => string;
  call: (call: LandingCall) => Promise<LandingReply>;
};

export type LandingOrigin = { origins: string[]; hosts: string[] };

export const LANDING_HEADER = 'x-feega-home';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const ROOT = '/';
const API_PREFIX = '/home/api/';
const FILE_PREFIX = '/home/';
const SAFE_FILE = /^\/home\/[\w.-]+(\/[\w.-]+)*$/;
const PARENT = '..';
const JSON_TYPE = 'application/json; charset=utf-8';

const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const headers = (type: string) => ({ 'content-type': type, 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Editor) });

const bodyOf = (request: IncomingMessage) =>
  new Promise<unknown>((resolve) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'));
      } catch {
        resolve(null);
      }
    });
  });

const trusted = (request: IncomingMessage, { origins, hosts }: LandingOrigin) => {
  const origin = request.headers.origin;
  const fromOwnPage = origin === undefined || origins.includes(origin);

  return request.headers[LANDING_HEADER] === '1' && fromOwnPage && hosts.includes(request.headers.host ?? '');
};

async function api(landing: Landing, request: IncomingMessage, response: ServerResponse, path: string, origin: LandingOrigin) {
  if (!trusted(request, origin)) {
    response.writeHead(HTTP_FORBIDDEN, headers(JSON_TYPE)).end(JSON.stringify({ ok: false, reason: 'Not from the Feega page.' }));
    return;
  }

  const body = request.method === 'POST' ? await bodyOf(request) : null;
  const reply = await landing.call({ method: request.method ?? 'GET', path, body });
  response.writeHead(reply.status, headers(JSON_TYPE)).end(JSON.stringify(reply.body));
}

async function file(webview: string, response: ServerResponse, path: string) {
  const type = TYPES[extname(path)];
  const content = type && !path.includes(PARENT) && SAFE_FILE.test(path) ? await readFile(join(webview, path)).catch(() => null) : null;
  if (content === null) {
    response.writeHead(HTTP_NOT_FOUND, feegaHeaders(FeegaServer.Editor)).end();
    return;
  }

  response.writeHead(HTTP_OK, headers(type)).end(content);
}

export async function serveLanding(landing: Landing, webview: string, request: IncomingMessage, response: ServerResponse, origin: LandingOrigin): Promise<boolean> {
  const path = new URL(request.url ?? ROOT, 'http://x').pathname;
  if (path === ROOT && landing.shown()) {
    response.writeHead(HTTP_OK, headers('text/html; charset=utf-8')).end(landing.html());
    return true;
  }
  if (path.startsWith(API_PREFIX)) {
    await api(landing, request, response, path, origin);
    return true;
  }
  if (path.startsWith(FILE_PREFIX)) {
    await file(webview, response, path);
    return true;
  }

  return false;
}
