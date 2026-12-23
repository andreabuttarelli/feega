import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { devProxy } from './dev-proxy';

const ETAG = '"page-v1"';
const HTML = '<html><head></head><body><h1>Hi</h1></body></html>';
const closers: (() => void)[] = [];

afterEach(() => closers.splice(0).forEach((close) => close()));

async function previewOfCachingApp() {
  const app: Server = createServer((req, res) => {
    if (req.headers['if-none-match'] === ETAG) {
      res.writeHead(304, { etag: ETAG }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html', etag: ETAG, 'last-modified': 'Wed, 01 Jan 2026 00:00:00 GMT', 'cache-control': 'public, max-age=31536000, immutable' }).end(HTML);
  });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');
  const proxy = await devProxy(`http://127.0.0.1:${(app.address() as { port: number }).port}`, dir);
  closers.push(() => (proxy.close(), app.close()));

  return proxy.url;
}

describe('a page we rewrite is never kept by the browser across sessions', () => {
  it('is served uncacheable and without validators', async () => {
    const reply = await fetch(await previewOfCachingApp());

    expect(reply.headers.get('cache-control')).toBe('no-store');
    expect(reply.headers.get('etag')).toBeNull();
    expect(reply.headers.get('last-modified')).toBeNull();
  });

  it('is answered in full to a browser that holds an older copy', async () => {
    const reply = await fetch(await previewOfCachingApp(), { headers: { 'if-none-match': ETAG, accept: 'text/html' } });

    expect(reply.status).toBe(200);
    expect(await reply.text()).toContain('/__feega/bridge.js');
  });
});
