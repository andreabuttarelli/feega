import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';

const OUTPUT = process.env.JOURNEY_APP_OUTPUT;
const PORT = Number(process.env.JOURNEY_APP_PORT);
const NOT_FOUND = 404;
const CONTENT_TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.map': 'application/json' };
const HEADERS_TO_DROP = new Set(['content-length', 'transfer-encoding', 'connection']);

const ROUTES = JSON.parse(readFileSync(join(OUTPUT, 'config.json'), 'utf8')).routes.filter((route) => route.src && route.dest).map((route) => ({ pattern: new RegExp(route.src), dest: route.dest }));
const CATCHALL = '/![-]/catchall';
const loaded = new Map();

const functionFor = async (pathname) => {
  const dest = ROUTES.find((route) => route.pattern.test(pathname))?.dest ?? CATCHALL;
  const dir = realpathSync(join(OUTPUT, 'functions', `${dest}.func`));
  if (!loaded.has(dir)) {
    const { handler } = JSON.parse(readFileSync(join(dir, '.vc-config.json'), 'utf8'));
    loaded.set(dir, import(pathToFileURL(join(dir, handler)).href).then((module) => module.default));
  }

  return loaded.get(dir);
};

const staticPathOf = (pathname) => {
  const path = join(OUTPUT, 'static', normalize(decodeURIComponent(pathname)));

  return path.startsWith(join(OUTPUT, 'static')) && existsSync(path) && statSync(path).isFile() ? path : null;
};

const requestOf = (req) => {
  const proto = req.headers['x-forwarded-proto'] ?? 'http';
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const headers = new Headers();
  Object.entries(req.headers).forEach(([name, value]) => [value].flat().forEach((one) => headers.append(name, one)));
  if (!headers.has('x-forwarded-for')) {
    headers.set('x-forwarded-for', req.socket.remoteAddress ?? '127.0.0.1');
  }

  return new Request(`${proto}://${req.headers.host}${req.url}`, { method: req.method, headers, ...(hasBody && { body: Readable.toWeb(req), duplex: 'half' }) });
};

const send = async (response, res) => {
  const headers = {};
  response.headers.forEach((value, name) => {
    if (!HEADERS_TO_DROP.has(name) && name !== 'set-cookie') {
      headers[name] = value;
    }
  });
  const cookies = response.headers.getSetCookie();
  res.writeHead(response.status, cookies.length ? { ...headers, 'set-cookie': cookies } : headers);
  if (!response.body) {
    res.end();

    return;
  }

  Readable.fromWeb(response.body).pipe(res);
};

createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://x').pathname;
  const file = req.method === 'GET' ? staticPathOf(pathname) : null;
  if (file) {
    res.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'public, max-age=3600' });
    createReadStream(file).pipe(res);

    return;
  }

  try {
    const app = await functionFor(pathname);
    await send(await app.fetch(requestOf(req)), res);
  } catch (error) {
    console.error('app-server', error);
    res.writeHead(500).end('app-server error');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`journey app listening on ${PORT}`));
