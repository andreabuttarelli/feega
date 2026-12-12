import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Device } from '@feega/properties-panel/devices';
import { chromeBinary } from './chrome';
import { pageProbe, type Probe } from './page-probe';

const BRIDGE_DIR = join(__dirname, '../../../../packages/source-map/src');
const BRIDGE_PREFIX = '/__feega/';

const HOME = `<!doctype html><html><head><title>Northwind</title><script type="module" src="${BRIDGE_PREFIX}bridge.js"></script></head>
<body style="margin:0;font-family:Arial">
<header data-feega-src="src/Nav.svelte:2:1" style="background:#102040;color:#fff;padding:16px"><a href="/pricing" style="color:#fff">Pricing</a> <a href="/gone" style="color:#fff">Docs</a></header>
<h1 data-feega-src="src/Hero.svelte:5:3" style="font-size:48px;margin:24px">Plan your launch</h1>
<div data-feega-src="src/Wide.svelte:9:1" style="width:900px;height:40px;background:#ddd">wide block</div>
<script>setTimeout(() => console.error('hydration failed'), 100)</script>
</body></html>`;

const binary = await chromeBinary();

describe.skipIf(!binary)('page probe', () => {
  let server: Server;
  let url: string;
  let probe: Probe;

  beforeAll(async () => {
    server = createServer((request, response) => {
      const path = request.url ?? '/';
      if (path.startsWith(BRIDGE_PREFIX)) {
        response.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(join(BRIDGE_DIR, path.slice(BRIDGE_PREFIX.length))));
        return;
      }
      if (path === '/gone') {
        response.writeHead(404).end('nope');
        return;
      }
      response.writeHead(200, { 'content-type': 'text/html' }).end(HOME);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    probe = pageProbe(async () => binary);
  });

  afterAll(async () => {
    await probe.close();
    server.close();
  });

  it('looks: a picture of the page and its elements with their source', async () => {
    const seen = await probe.look(url, Device.Desktop);

    expect(Buffer.from(seen.png, 'base64').subarray(1, 4).toString()).toBe('PNG');
    expect(seen.outline.page.title).toBe('Northwind');
    expect(seen.outline.elements.find((e) => e.text === 'Plan your launch')).toMatchObject({ role: 'heading', level: 1, src: 'src/Hero.svelte:5:3', font: { size: 48 } });
  });

  it('checks: errors, broken links and what sticks out on a phone', async () => {
    const found = await probe.check(url, Device.Phone);

    expect(found.report.errors.map((e) => e.message)).toContain('hydration failed');
    expect(found.report.overflow.elements.map((e) => e.src)).toContain('src/Wide.svelte:9:1');
    expect(found.statuses).toMatchObject({ '/gone': 404, '/pricing': 200 });
  });

  it('puts two pictures side by side', async () => {
    const a = (await probe.look(url, Device.Phone)).png;

    const both = Buffer.from(await probe.sideBySide([{ label: 'Base', png: a }, { label: 'Bold', png: a }]), 'base64');

    expect(both.readUInt32BE(16)).toBeGreaterThan(390 * 2);
  });

  it('says so when the page has no Feega bridge', async () => {
    const bare = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><p>plain</p>'));
    await new Promise<void>((resolve) => bare.listen(0, '127.0.0.1', resolve));

    await expect(probe.look(`http://127.0.0.1:${(bare.address() as { port: number }).port}/`, Device.Desktop)).rejects.toThrow('feega-source-map');
    bare.close();
  });
});
