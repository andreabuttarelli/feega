import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { devProxy, type ProxyOptions } from './dev-proxy';

const PAGE = '<html><head></head><body><h1>Hi</h1></body></html>';
const DOCUMENT = { accept: 'text/html', 'sec-fetch-dest': 'document' };
const closers: (() => void)[] = [];

afterEach(() => closers.splice(0).forEach((close) => close()));

type Answer = { status: number; body: string };

async function appAnswering(answer: () => Answer) {
  const app: Server = createServer((_req, res) => {
    const { status, body } = answer();
    res.writeHead(status, { 'content-type': 'text/html' }).end(body);
  });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  closers.push(() => app.close());

  return app;
}

async function previewOf(app: Server, options: ProxyOptions = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');
  const proxy = await devProxy(`http://127.0.0.1:${(app.address() as { port: number }).port}`, dir, undefined, options);
  closers.push(() => proxy.close());

  return proxy.url;
}

describe('a page opened while the dev server is still starting', () => {
  it('reloads by itself when the server answers 502 first', async () => {
    let starting = true;
    const url = await previewOf(await appAnswering(() => (starting ? { status: 502, body: '' } : { status: 200, body: PAGE })));

    const first = await fetch(url, { headers: DOCUMENT });
    expect(await first.text()).toContain('location.reload');

    starting = false;
    const second = await fetch(url, { headers: DOCUMENT });
    expect(second.status).toBe(200);
    expect(await second.text()).toContain('<h1>Hi</h1>');
  });

  it('reloads by itself when nothing listens yet', async () => {
    const app = await appAnswering(() => ({ status: 200, body: PAGE }));
    const url = await previewOf(app);
    await new Promise<void>((resolve) => app.close(() => resolve()));

    const reply = await fetch(url, { headers: DOCUMENT });

    expect(await reply.text()).toContain('location.reload');
  });

  it('waits through a 500 while the first page compiles', async () => {
    let compiling = true;
    const url = await previewOf(await appAnswering(() => (compiling ? { status: 500, body: '<h1>boom</h1>' } : { status: 200, body: PAGE })));

    const first = await fetch(url, { headers: DOCUMENT });
    const text = await first.text();

    expect(text).toContain('location.reload');
    expect(text).toContain('compiling the first page');
    expect(text).not.toContain('boom');

    compiling = false;
    expect((await fetch(url, { headers: DOCUMENT })).status).toBe(200);
  });

  it('shows the real 500 once the page answered well before', async () => {
    let broken = false;
    const url = await previewOf(await appAnswering(() => (broken ? { status: 500, body: '<h1>boom</h1>' } : { status: 200, body: PAGE })));
    await fetch(url, { headers: DOCUMENT });

    broken = true;
    const reply = await fetch(url, { headers: DOCUMENT });

    expect(reply.status).toBe(500);
    expect(await reply.text()).toContain('boom');
  });

  it('shows the real 500 when the first compile outlasts the wait', async () => {
    const url = await previewOf(await appAnswering(() => ({ status: 500, body: '<h1>boom</h1>' })), { firstCompileMs: 0 });

    const reply = await fetch(url, { headers: DOCUMENT });

    expect(reply.status).toBe(500);
    expect(await reply.text()).toContain('boom');
  });

  it('waits through a 404 before the first page answers well', async () => {
    let compiling = true;
    const url = await previewOf(await appAnswering(() => (compiling ? { status: 404, body: '<h1>Not Found</h1>' } : { status: 200, body: PAGE })));

    const first = await fetch(url, { headers: DOCUMENT });
    const text = await first.text();

    expect(text).toContain('location.reload');
    expect(text).toContain('compiling the first page');
    expect(text).not.toContain('Not Found');

    compiling = false;
    expect((await fetch(url, { headers: DOCUMENT })).status).toBe(200);
  });

  it('shows the real 404 once the page answered well before', async () => {
    let missing = false;
    const url = await previewOf(await appAnswering(() => (missing ? { status: 404, body: '<h1>Not Found</h1>' } : { status: 200, body: PAGE })));
    await fetch(url, { headers: DOCUMENT });

    missing = true;
    const reply = await fetch(url, { headers: DOCUMENT });

    expect(reply.status).toBe(404);
    expect(await reply.text()).toContain('Not Found');
  });

  it('shows the real 404 for the not-found preview route even before a good start', async () => {
    const url = await previewOf(await appAnswering(() => ({ status: 404, body: '<h1>Not Found</h1>' })));

    const reply = await fetch(`${url}__feega-not-found`, { headers: DOCUMENT });

    expect(reply.status).toBe(404);
    expect(await reply.text()).toContain('Not Found');
  });

  it('shows the real 404 when the first compile outlasts the wait', async () => {
    const url = await previewOf(await appAnswering(() => ({ status: 404, body: '<h1>Not Found</h1>' })), { firstCompileMs: 0 });

    const reply = await fetch(url, { headers: DOCUMENT });

    expect(reply.status).toBe(404);
    expect(await reply.text()).toContain('Not Found');
  });

  it('does not hide a page that really is missing for the whole first compile', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    closers.push(() => vi.useRealTimers());
    const url = await previewOf(await appAnswering(() => ({ status: 404, body: '<h1>Not Found</h1>' })));
    await fetch(url, { headers: DOCUMENT });

    vi.setSystemTime(Date.now() + 15_000);
    const reply = await fetch(url, { headers: DOCUMENT });

    expect(reply.status).toBe(404);
  });

  it('shows a 500 from the start after ten seconds, not after the whole first compile', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    closers.push(() => vi.useRealTimers());
    const url = await previewOf(await appAnswering(() => ({ status: 500, body: '<h1>boom</h1>' })));
    await fetch(url, { headers: DOCUMENT });

    vi.setSystemTime(Date.now() + 15_000);
    const reply = await fetch(url, { headers: DOCUMENT });

    expect(reply.status).toBe(500);
  });

  it('keeps 502 for what is not a page', async () => {
    const url = await previewOf(await appAnswering(() => ({ status: 502, body: '' })));

    const reply = await fetch(url, { headers: { accept: '*/*' } });

    expect(reply.status).toBe(502);
  });
});
