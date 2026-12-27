import { spawn, spawnSync } from 'node:child_process';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { devProxy } from './dev-proxy';

const MB = 1024 * 1024;
const BODY = Buffer.alloc(4 * MB);
const CANCELLED = 12;
const PHOTO = Buffer.alloc(5 * MB);
const UPLOADS = 8;
const LONG_MB = 200;
const HELD_AT_MOST = 24 * MB;
const PAUSE_MS = 1500;
const PROXY = fileURLToPath(new URL('./dev-proxy.ts', import.meta.url));
const IN_BUN = `
const { heapStats } = await import('bun:jsc');
const { devProxy } = await import(process.env.PROXY);
console.log((await devProxy(process.env.APP, process.env.BRIDGE)).url);
process.stdin.on('data', () => (Bun.gc(true), console.log(heapStats().extraMemorySize)));`;
const hasBun = spawnSync('bun', ['--version']).status === 0;

const undo: (() => void)[] = [];

afterEach(() => undo.splice(0).forEach((step) => step()));

async function appThat(answers: (request: IncomingMessage, response: ServerResponse) => void) {
  const seen = { asked: 0, open: 0 };
  const server = createServer((request, response) => {
    seen.asked++;
    seen.open++;
    response.on('close', () => seen.open--);
    answers(request, response);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  undo.push(() => (server.closeAllConnections(), server.close()));

  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}

const video = (_request: IncomingMessage, response: ServerResponse) => void response.writeHead(200, { 'content-type': 'video/mp4', 'content-length': BODY.length }).end(BODY);

function longVideo() {
  const sent = { bytes: 0 };
  const piece = Buffer.alloc(MB);
  const answers = (_request: IncomingMessage, response: ServerResponse) => {
    response.writeHead(200, { 'content-type': 'video/mp4', 'content-length': LONG_MB * MB });
    const more = () => {
      while (sent.bytes < LONG_MB * MB && !response.destroyed) {
        sent.bytes += piece.length;
        if (!response.write(piece)) {
          response.once('drain', more);
          return;
        }
      }
      response.end();
    };
    more();
  };

  return { sent, answers };
}

function pageAsking(proxy: string, method = 'GET', body = '') {
  const { host, hostname, port } = new URL(proxy);
  const page = connect(Number(port), hostname);
  page.on('error', () => undefined);
  page.write(`${method} /film.mp4 HTTP/1.1\r\nHost: ${host}\r\ncontent-length: ${body.length}\r\n\r\n${body}`);
  undo.push(() => void page.destroy());

  return page;
}

const firstBytes = (page: ReturnType<typeof connect>) => new Promise<void>((done) => page.once('data', () => (page.pause(), done())));

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function cancelMany(proxy: string) {
  for (let done = 0; done < CANCELLED; done++) {
    const page = pageAsking(proxy);
    await firstBytes(page);
    page.destroy();
  }
}

async function inBun(app: string) {
  const host = spawn('bun', ['-e', IN_BUN], { env: { ...process.env, PROXY, APP: app, BRIDGE: tmpdir() }, stdio: ['pipe', 'pipe', 'inherit'] });
  undo.push(() => void host.kill());
  const said = () => new Promise<string>((resolve) => host.stdout.once('data', (line) => resolve(String(line).trim())));
  const kept = async () => {
    const answer = said();
    host.stdin.write('\n');

    return Number(await answer);
  };

  return { url: await said(), kept };
}

async function inNode(app: string) {
  const proxy = await devProxy(app, tmpdir());
  undo.push(proxy.close);

  return { url: proxy.url };
}

it.skipIf(!hasBun)('keeps nothing of the bodies a page cancelled, in Bun', async () => {
  const app = await appThat(video);
  const { url, kept } = await inBun(app.url);

  await cancelMany(url);

  expect(app.seen.asked).toBe(CANCELLED);
  await expect.poll(kept, { timeout: 8000, interval: 300 }).toBeLessThan(BODY.length * 2);
}, 20_000);

describe.each([
  { runtime: 'Node', serve: inNode, skipped: false },
  { runtime: 'Bun', serve: inBun, skipped: !hasBun }
])('a body on its way to a page, in $runtime', ({ serve, skipped }) => {
  it.skipIf(skipped)('lets go of the dev server when a page cancels', async () => {
    const app = await appThat(video);
    const { url } = await serve(app.url);

    await cancelMany(url);

    await expect.poll(() => app.seen.open, { timeout: 4000 }).toBe(0);
  }, 20_000);

  it.skipIf(skipped).each(['GET', 'POST'])('waits for a page that paused, and stops when that page goes (%s)', async (method) => {
    const { sent, answers } = longVideo();
    const app = await appThat(answers);
    const { url } = await serve(app.url);
    const page = pageAsking(url, method, method === 'POST' ? 'asked' : '');

    await firstBytes(page);
    await wait(PAUSE_MS);
    expect(sent.bytes).toBeLessThan(HELD_AT_MOST);

    page.destroy();
    await expect.poll(() => app.seen.open, { timeout: 4000 }).toBe(0);
    expect(sent.bytes).toBeLessThan(HELD_AT_MOST);
  }, 20_000);

  it.skipIf(skipped)('gives all of a long body to a page that paused and went on', async () => {
    const { answers } = longVideo();
    const { url } = await serve((await appThat(answers)).url);
    const page = pageAsking(url);
    let got = 0;
    page.on('data', (piece) => (got += piece.length));

    await firstBytes(page);
    await wait(PAUSE_MS);
    page.resume();

    await expect.poll(() => got, { timeout: 10_000 }).toBeGreaterThan(LONG_MB * MB);
  }, 20_000);

  it.skipIf(skipped)('takes a photo sent by a form, every time', async () => {
    const app = await appThat((request, response) => {
      let got = 0;
      request.on('data', (piece) => (got += piece.length)).on('end', () => response.end(String(got)));
    });
    const { url } = await serve(app.url);

    for (let sent = 0; sent < UPLOADS; sent++) {
      const reply = await fetch(new URL('/photo', url), { method: 'POST', body: PHOTO, signal: AbortSignal.timeout(3000) });
      expect(await reply.text()).toBe(String(PHOTO.length));
    }
  }, 20_000);

  it.skipIf(skipped)('drops an upload when its page goes', async () => {
    const reading: (() => void)[] = [];
    const app = await appThat((request) => void request.once('data', () => (request.pause(), reading.push(() => request.resume()))));
    const { url } = await serve(app.url);
    const { host, hostname, port } = new URL(url);
    const page = connect(Number(port), hostname);
    page.on('error', () => undefined);
    page.write(`POST /upload HTTP/1.1\r\nHost: ${host}\r\ncontent-length: ${LONG_MB * MB}\r\n\r\n`);
    page.write(Buffer.alloc(MB));
    await expect.poll(() => reading.length).toBe(1);
    page.destroy();
    reading.forEach((resume) => resume());
    await expect.poll(() => app.seen.open, { timeout: 4000 }).toBe(0);
  }, 20_000);

  it.skipIf(skipped)('keeps no POST stream open once its page is gone', async () => {
    const app = await appThat((_request, response) => void response.writeHead(200, { 'content-type': 'text/event-stream' }).write('data: now\n\n'));
    const { url } = await serve(app.url);
    const page = pageAsking(url, 'POST', 'asked');
    await firstBytes(page);
    page.destroy();

    await expect.poll(() => app.seen.open, { timeout: 4000 }).toBe(0);
  }, 20_000);

  it.skipIf(skipped)('keeps the meaning of every kind of answer', async () => {
    const packed = gzipSync('packed');
    const answers: Record<string, (request: IncomingMessage, response: ServerResponse) => void> = {
      '/range': (request, response) => void response.writeHead(206, { 'content-range': 'bytes 2-4/9', 'content-length': 3, 'x-asked': String(request.headers.range) }).end('cde'),
      '/head': (_request, response) => void response.writeHead(200, { 'content-length': 99 }).end(),
      '/same': (_request, response) => void response.writeHead(304, { etag: '"a"' }).end(),
      '/moved': (_request, response) => void response.writeHead(302, { location: '/range' }).end(),
      '/packed': (_request, response) => void response.writeHead(200, { 'content-encoding': 'gzip' }).end(packed),
      '/cookies': (_request, response) => void response.writeHead(200, { 'set-cookie': ['a=1', 'b=2'] }).end('ok'),
      '/upload': (request, response) => void request.pipe(response),
      '/broken': (_request, response) => (response.writeHead(200, { 'content-length': 99 }), response.write('half'), setTimeout(() => response.destroy(), 100)),
      '/events': (_request, response) => void response.writeHead(200, { 'content-type': 'text/event-stream' }).write('data: now\n\n')
    };
    const app = await appThat((request, response) => answers[request.url ?? ''](request, response));
    const { url } = await serve(app.url);
    const ask = (path: string, init: RequestInit = {}) => fetch(new URL(path, url), { redirect: 'manual', ...init });

    const range = await ask('/range', { headers: { range: 'bytes=2-4' } });
    expect([range.status, range.headers.get('content-range'), range.headers.get('x-asked'), await range.text()]).toEqual([206, 'bytes 2-4/9', 'bytes=2-4', 'cde']);
    const head = await ask('/head', { method: 'HEAD' });
    expect([head.status, head.headers.get('content-length'), await head.text()]).toEqual([200, '99', '']);
    expect((await ask('/same', { headers: { 'if-none-match': '"a"' } })).status).toBe(304);
    const moved = await ask('/moved');
    expect([moved.status, moved.headers.get('location')]).toEqual([302, '/range']);
    expect(await (await ask('/packed')).text()).toBe('packed');
    expect((await ask('/cookies')).headers.getSetCookie()).toHaveLength(2);
    const upload = 'u'.repeat(3 * MB);
    expect(await (await ask('/upload', { method: 'POST', body: upload })).text()).toBe(upload);
    const chunked = new Blob(['one', 'two']).stream();
    expect(await (await ask('/upload', { method: 'PUT', body: chunked, duplex: 'half' } as RequestInit)).text()).toBe('onetwo');
    await expect(ask('/broken').then((reply) => reply.text())).rejects.toThrow();
    const events = (await ask('/events')).body!.getReader();
    expect(new TextDecoder().decode((await events.read()).value)).toBe('data: now\n\n');
    await events.cancel();
  }, 20_000);
});
