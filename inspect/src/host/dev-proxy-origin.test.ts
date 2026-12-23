import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { devProxy, useOriginPorts } from './dev-proxy';
import { bindable, fileOrigins, originPorts } from './preview-origin';

const closers: (() => void)[] = [];

afterEach(() => {
  closers.splice(0).forEach((close) => close());
  useOriginPorts(null);
});

async function app() {
  const server: Server = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<html><head></head><body></body></html>'));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  closers.push(() => server.close());
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');

  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, dir };
}

const remembering = () => useOriginPorts(originPorts({ book: fileOrigins(join(mkdtempSync(join(tmpdir(), 'origins-')), 'ports.json')), free: bindable, log: () => undefined, first: 41_400, count: 10 }));

describe('the address a project previews on', () => {
  it('is the same after the proxy restarts', async () => {
    remembering();
    const { url, dir } = await app();
    const first = await devProxy(url, dir, undefined, { stable: '/work/shop' });
    first.close();
    const second = await devProxy(url, dir, undefined, { stable: '/work/shop' });
    closers.push(second.close);

    expect(second.url).toBe(first.url);
  });

  it('is different for another project running at the same time', async () => {
    remembering();
    const { url, dir } = await app();
    const shop = await devProxy(url, dir, undefined, { stable: '/work/shop' });
    const blog = await devProxy(url, dir, undefined, { stable: '/work/blog' });
    closers.push(shop.close, blog.close);

    expect(blog.url).not.toBe(shop.url);
  });

  it('is random when nothing remembers it', async () => {
    const { url, dir } = await app();
    const one = await devProxy(url, dir, undefined, { stable: '/work/shop' });
    closers.push(one.close);

    expect(one.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
  });
});
