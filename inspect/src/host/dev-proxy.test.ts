import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as createSocketServer } from 'node:net';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRIDGE_PATH, PageBridge, VARIANT_HEADER, devProxy, withBridge } from './dev-proxy';
import { FEEGA_SERVER_HEADER, FeegaServer } from './feega-server';

describe('withBridge', () => {
  it('adds the bridge script before </head>', () => {
    expect(withBridge('<html><head><title>x</title></head><body></body></html>')).toBe(`<html><head><title>x</title><script type="module" src="${BRIDGE_PATH}bridge.js"></script></head><body></body></html>`);
  });

  it('a page without head gets it at the start of body', () => {
    expect(withBridge('<body>hi</body>')).toContain(`<body><script type="module" src="${BRIDGE_PATH}bridge.js"></script>hi`);
  });
});

describe('devProxy', () => {
  it('serves the page with the bridge and the bridge files themselves', async () => {
    const app = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<html><head></head><body></body>'));
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    const target = `http://127.0.0.1:${(app.address() as { port: number }).port}`;
    const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
    writeFileSync(join(dir, 'bridge.js'), 'export {};');

    const proxy = await devProxy(target, dir);
    const page = await (await fetch(proxy.url)).text();
    const bridge = await fetch(`${proxy.url}${BRIDGE_PATH.slice(1)}bridge.js`);

    expect(page).toContain(`${BRIDGE_PATH}bridge.js`);
    expect(bridge.headers.get('content-type')).toContain('javascript');
    proxy.close();
    app.close();
  });

  it('passes the mount routes of the dev server through to it', async () => {
    const app = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/plain' }).end(`app ${req.url}`));
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    const target = `http://127.0.0.1:${(app.address() as { port: number }).port}`;
    const proxy = await devProxy(target, tmpdir());

    const mount = await fetch(`${proxy.url}${BRIDGE_PATH.slice(1)}mount?file=a.astro`);

    expect(await mount.text()).toBe('app /__feega/mount?file=a.astro');
    proxy.close();
    app.close();
  });

  it('survives an upstream that breaks its own reply after the headers went out', async () => {
    const broken = createSocketServer((socket) => {
      socket.on('data', () => socket.write('HTTP/1.1 200 OK\r\ncontent-type: text/plain\r\ntransfer-encoding: chunked\r\n\r\n5\r\nhello\r\nZZZ not a chunk\r\n'));
      socket.on('error', () => undefined);
    });
    await new Promise<void>((r) => broken.listen(0, '127.0.0.1', r));
    const target = `http://127.0.0.1:${(broken.address() as { port: number }).port}`;
    const proxy = await devProxy(target, tmpdir());
    const crashed: Error[] = [];
    const watch = (error: Error) => void crashed.push(error);
    process.on('uncaughtException', watch);

    await fetch(proxy.url, { signal: AbortSignal.timeout(1500) }).then((r) => r.text()).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 200));
    process.off('uncaughtException', watch);

    expect(crashed).toEqual([]);
    proxy.close();
    broken.close();
  });

  it('marks every reply as a Feega server so no other instance attaches to it', async () => {
    const app = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/css' }).end('a{}'));
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    const target = `http://127.0.0.1:${(app.address() as { port: number }).port}`;
    const proxy = await devProxy(target, tmpdir());

    const page = await fetch(proxy.url);
    const bridge = await fetch(`${proxy.url}${BRIDGE_PATH.slice(1)}bridge.js`);

    expect(page.headers.get(FEEGA_SERVER_HEADER)).toBe(FeegaServer.Proxy);
    expect(bridge.headers.get(FEEGA_SERVER_HEADER)).toBe(FeegaServer.Proxy);
    proxy.close();
    app.close();
  });
});

const BRIDGE_SOURCE = resolve(__dirname, '../../../packages/source-map/src');

function importsOf(file: string): string[] {
  const source = readFileSync(join(BRIDGE_SOURCE, file), 'utf8');
  return [...source.matchAll(/from '\.\/([^']+\.js)'/g)].map((m) => m[1]);
}

function closureOf(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  importsOf(file).forEach((f) => closureOf(f, seen));
  return seen;
}

describe('bridge modules', () => {
  it('the proxy serves every module the bridge imports', async () => {
    const app = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<html><head></head></html>'));
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    const proxy = await devProxy(`http://127.0.0.1:${(app.address() as { port: number }).port}`, BRIDGE_SOURCE);

    const statuses = await Promise.all([...closureOf('bridge.js')].map(async (f) => [f, (await fetch(`${proxy.url}${BRIDGE_PATH.slice(1)}${f}`)).status]));

    proxy.close();
    app.close();
    expect(statuses.filter(([, status]) => status !== 200)).toEqual([]);
  });

  it('tells the app which design variant a preview shows, on every request', async () => {
    const app = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/plain' }).end(`variant ${req.headers[VARIANT_HEADER] ?? 'none'}`));
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    const target = `http://127.0.0.1:${(app.address() as { port: number }).port}`;
    const plain = await devProxy(target, tmpdir());
    const bold = await devProxy(target, tmpdir(), undefined, { variant: 'bold' });

    expect(await (await fetch(`${plain.url}src/a.js`)).text()).toBe('variant none');
    expect(await (await fetch(`${bold.url}src/a.js`)).text()).toBe('variant bold');
    plain.close();
    bold.close();
    app.close();
  });

  it('leaves a page that already carries the bridge without a second one', async () => {
    const app = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<html><head></head><body></body>'));
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    const target = `http://127.0.0.1:${(app.address() as { port: number }).port}`;
    const proxy = await devProxy(target, tmpdir(), undefined, { variant: 'bold', bridge: PageBridge.Present });

    expect(await (await fetch(proxy.url)).text()).not.toContain(BRIDGE_PATH);
    proxy.close();
    app.close();
  });
});
