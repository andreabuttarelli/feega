import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { devProxy } from './dev-proxy';
import { CLEAR_SITE_DATA, STORAGE_DIRECTIVE } from './fresh-storage';
import { SHARE_LANE } from './feega-server';

const closers: (() => void)[] = [];

afterEach(() => closers.splice(0).forEach((close) => close()));

const IFRAME = { 'sec-fetch-dest': 'iframe' };

async function preview() {
  const app: Server = createServer((req, res) => {
    const page = req.url === '/app.js';
    res.writeHead(200, { 'content-type': page ? 'text/javascript' : 'text/html' }).end(page ? 'export {};' : '<html><head></head><body></body></html>');
  });
  await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');
  const proxy = await devProxy(`http://127.0.0.1:${(app.address() as { port: number }).port}`, dir);
  closers.push(() => (proxy.close(), app.close()));

  return (path: string, headers: Record<string, string> = IFRAME) => fetch(`${proxy.url}${path.slice(1)}`, { headers }).then((reply) => reply.headers.get(CLEAR_SITE_DATA));
}

describe('a preview starts on storage it did not inherit', () => {
  it('clears the origin storage on the first page a frame loads', async () => {
    const get = await preview();

    expect(await get('/')).toBe(STORAGE_DIRECTIVE);
  });

  it('keeps what the app saves on every later page', async () => {
    const get = await preview();
    await get('/');

    expect(await get('/')).toBeNull();
    expect(await get('/other')).toBeNull();
  });

  it('is not spent by a request that is not a page', async () => {
    const get = await preview();

    expect(await get('/app.js', { 'sec-fetch-dest': 'script' })).toBeNull();
    expect(await get('/')).toBe(STORAGE_DIRECTIVE);
  });

  it('is not spent by a guest who opened the shared link', async () => {
    const get = await preview();

    expect(await get('/', { ...IFRAME, [SHARE_LANE]: '1' })).toBeNull();
    expect(await get('/')).toBe(STORAGE_DIRECTIVE);
  });
});
