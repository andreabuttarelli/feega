import { createReadStream } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { BOARDS_DIR, isSafeId } from '../../../packages/boards/src/model';
import { MOUNT_ROUTE, NESTED_HOST } from '../../../packages/source-map/src/mount-page';
import { relayBody } from './body-relay';
import { FeegaServer, feegaHeaders } from './feega-server';
import { stampFile } from './html-map';
import { MIME, fileOf } from './static-dev';

const FOLDER_ROUTE = '/__feega/folder/';
const HTML_EXT = '.html';
const MEDIA = new Set(['.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.woff', '.woff2', '.ttf', '.mp4', '.webm', '.css']);
const NO_ENTRY = '';
const WRITE_WAIT_MS = 3000;
const WRITE_POLL_MS = 100;
const OK = 200;
const NOT_FOUND = 404;
const HEADERS = { 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Proxy) };

const pageOf = (frame: string, file: string, live: boolean): string => `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<base href="${FOLDER_ROUTE}">
<style>body { font-family: system-ui, sans-serif; }</style>
${live ? '' : `<script>window[${NESTED_HOST}] = true;</script>`}
</head>
<body>
<div id="root">${frame}</div>
<script type="module">
import { runMount } from '/__feega/mount-runtime.js';
runMount({ Target: true, name: '', file: ${JSON.stringify(file)}, props: {}, controlsUrl: 'data:application/json,{}', render: () => () => undefined });
</script>
</body>
</html>
`;

function isFrameFile(file: string): boolean {
  const [board, name, ...rest] = file.startsWith(`${BOARDS_DIR}/`) ? file.slice(BOARDS_DIR.length + 1).split('/') : [];

  return Boolean(name) && rest.length === 0 && isSafeId(board) && isSafeId(name.slice(0, -HTML_EXT.length));
}

async function frameAt(root: string, file: string): Promise<string | null> {
  if (!isFrameFile(file)) {
    return null;
  }

  const real = await realpath(join(root, file)).catch(() => null);

  return real?.startsWith((await realpath(root)) + sep) ? readFile(real, 'utf8') : null;
}

async function frameSoon(root: string, file: string): Promise<string | null> {
  const end = Date.now() + WRITE_WAIT_MS;
  let frame = await frameAt(root, file);
  while (frame === null && isFrameFile(file) && Date.now() < end) {
    await sleep(WRITE_POLL_MS);
    frame = await frameAt(root, file);
  }

  return frame;
}

async function mediaAt(root: string, path: string): Promise<string | null> {
  if (!MEDIA.has(extname(path).toLowerCase())) {
    return null;
  }

  const file = await fileOf(root, path, NO_ENTRY).catch(() => null);

  return file === 'forbidden' ? null : file;
}

export const drawsHtmlFrame = (url: URL): boolean => url.pathname.endsWith(MOUNT_ROUTE) && (url.searchParams.get('file') ?? '').endsWith(HTML_EXT);

const servesFolder = (url: URL): boolean => url.pathname.startsWith(FOLDER_ROUTE);

export async function answerFolder(root: string, req: IncomingMessage, res: ServerResponse, bridged: (page: string) => string): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://base');
  const send = (status: number, type: string, body: string) => void res.writeHead(status, { 'content-type': type, ...HEADERS }).end(body);
  if (drawsHtmlFrame(url)) {
    const file = url.searchParams.get('file')!;
    const frame = await frameSoon(root, file);
    frame === null ? send(NOT_FOUND, MIME['.txt'], 'Not found') : send(OK, MIME[HTML_EXT], bridged(pageOf(stampFile(frame, file), file, url.searchParams.has('live'))));

    return true;
  }
  if (servesFolder(url)) {
    const path = await mediaAt(root, url.pathname.slice(FOLDER_ROUTE.length));
    if (path === null) {
      send(NOT_FOUND, MIME['.txt'], 'Not found');

      return true;
    }
    res.writeHead(OK, { 'content-type': MIME[extname(path).toLowerCase()], ...HEADERS });
    relayBody(createReadStream(path), res);

    return true;
  }

  return false;
}
