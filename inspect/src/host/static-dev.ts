import { access, readFile, readdir, realpath, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { relayBody } from './body-relay';
import { rejectsRequest } from './local-guard';
import { extname, join, normalize, sep } from 'node:path';

export const STATIC_FOLDERS = ['', 'public', 'src', 'docs', 'www', 'site', 'dist', 'build', 'out'];

export const WRANGLER_FILES = ['wrangler.toml', 'wrangler.jsonc', 'wrangler.json'];

const WRANGLER_FOLDER = [/\[assets\][^[]*?directory\s*=\s*["']([^"']+)["']/, /pages_build_output_dir\s*=\s*["']([^"']+)["']/, /"assets"\s*:\s*\{[^}]*"directory"\s*:\s*"([^"]+)"/, /"pages_build_output_dir"\s*:\s*"([^"]+)"/];

const cleanFolder = (folder: string) => folder.replace(/^\.\//, '').replace(/\/$/, '');

async function wranglerFolder(root: string): Promise<string | null> {
  for (const name of WRANGLER_FILES) {
    const text = await readFile(join(root, name), 'utf8').catch(() => null);
    const found = text === null ? null : WRANGLER_FOLDER.map((pattern) => text.match(pattern)?.[1]).find(Boolean);
    if (found) {
      return cleanFolder(found);
    }
  }

  return null;
}

const INDEX = 'index.html';
const HOST = '127.0.0.1';
const NOT_FOUND = 404;
const FORBIDDEN = 403;
const OK = 200;

export const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

const FALLBACK_MIME = 'application/octet-stream';
const HIDDEN = /(^|[\\/])(\.|node_modules([\\/]|$))/;

const exists = (path: string) => access(path).then(() => true, () => false);

const PAGE = /\.html?$/i;

export async function entryOf(dir: string): Promise<string | null> {
  if (await exists(join(dir, INDEX))) {
    return INDEX;
  }

  const pages = (await readdir(dir).catch(() => [])).filter((name) => PAGE.test(name));

  return pages.length === 1 ? pages[0] : null;
}

export async function staticFolderOf(root: string): Promise<string | null> {
  const named = await wranglerFolder(root);
  for (const folder of named === null ? STATIC_FOLDERS : [named, ...STATIC_FOLDERS]) {
    if ((await entryOf(join(root, folder))) !== null) {
      return folder;
    }
  }

  return null;
}

const inside = (dir: string, path: string) => path === dir || path.startsWith(dir + sep);

export async function fileOf(dir: string, urlPath: string, entry: string): Promise<string | null | 'forbidden'> {
  const relative = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^[\\/]+/, '');
  if (relative.startsWith('..') || HIDDEN.test(relative)) {
    return 'forbidden';
  }

  const path = join(dir, relative);
  if (!path.startsWith(dir + sep) && path !== dir) {
    return 'forbidden';
  }

  const real = await realpath(path).catch(() => null);
  if (real !== null && !inside(await realpath(dir), real)) {
    return 'forbidden';
  }

  const info = await stat(path).catch(() => null);
  if (info?.isDirectory()) {
    return path === dir ? join(dir, entry) : (await exists(join(path, INDEX))) ? join(path, INDEX) : null;
  }

  return info ? path : null;
}

export type Served = { url: string; port: number; close: () => void };

export type PageStamp = (page: string, path: string) => string;

const unstamped: PageStamp = (page) => page;

async function send(dir: string, file: string, stamp: PageStamp, reply: ServerResponse) {
  const head = { 'content-type': MIME[extname(file).toLowerCase()] ?? FALLBACK_MIME, 'cache-control': 'no-store' };
  if (PAGE.test(file)) {
    const page = await readFile(file, 'utf8');
    reply.writeHead(OK, head).end(stamp(page, file.slice(dir.length + 1).split(sep).join('/')));
    return;
  }

  const { size } = await stat(file);
  reply.writeHead(OK, { ...head, 'content-length': size });
  relayBody(createReadStream(file), reply);
}

export async function serveStatic(dir: string, stamp: PageStamp = unstamped): Promise<Served> {
  const entry = (await entryOf(dir)) ?? INDEX;
  const server: Server = createServer(async (request, reply) => {
    if (rejectsRequest({ method: request.method, upgrade: false, headers: request.headers }, (server.address() as { port: number }).port)) {
      return void reply.writeHead(FORBIDDEN).end();
    }
    const file = await fileOf(dir, request.url ?? '/', entry).catch(() => null);
    if (file === 'forbidden') {
      return void reply.writeHead(FORBIDDEN).end();
    }
    if (file === null) {
      return void reply.writeHead(NOT_FOUND, { 'content-type': MIME['.txt'] }).end('Not found');
    }

    await send(dir, file, stamp, reply);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, HOST, () => {
      const { port } = server.address() as { port: number };
      resolve({ url: `http://${HOST}:${port}/`, port, close: () => (server.closeAllConnections(), server.close()) });
    });
  });
}
