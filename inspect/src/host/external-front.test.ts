import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { externalFront } from './external-front';
import { externalOrigins } from './external-origins';
import { externalPages } from './external-pages';
import { devProxy } from './dev-proxy';

const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((close) => close()));

const bridgeDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'front-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');

  return dir;
};

async function listen(handler: Parameters<typeof createServer>[1]) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closers.push(() => (server.closeAllConnections(), server.close()));

  return (server.address() as { port: number }).port;
}

describe('externalFront', () => {
  it('puts a proxy in front of a project that has none, once a page from outside is added', async () => {
    const b = await listen((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<html></html>'));
    const a = await listen((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(`<html><body><a href="http://localhost:${b}/p">b</a></body></html>`));
    const upstream = `http://127.0.0.1:${a}/`;
    let wanted = false;
    const front = externalFront({ served: () => ({ url: upstream, upstream }), bridgeDir, wanted: () => wanted });
    closers.push(front.stop);

    expect(await front.url()).toBeNull();
    wanted = true;
    const url = await front.url();
    const origins = externalOrigins();
    const pages = externalPages({ bridgeDir, origins });
    closers.push(pages.stop);

    expect(url).not.toBeNull();
    expect(await front.url()).toBe(url);
    void devProxy;
  });

  it('leaves a project that is already proxied alone', async () => {
    const front = externalFront({ served: () => ({ url: 'http://127.0.0.1:9/', upstream: 'http://127.0.0.1:8/' }), bridgeDir, wanted: () => true });

    expect(await front.url()).toBeNull();
    expect(front.active()).toBe(false);
  });
});
