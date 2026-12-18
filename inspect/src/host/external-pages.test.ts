import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BRIDGE_PATH, devProxy } from './dev-proxy';
import { externalOrigins } from './external-origins';
import { externalPages } from './external-pages';

const servers: Server[] = [];
const closers: (() => void)[] = [];

async function serve(handler: Parameters<typeof createServer>[1]): Promise<{ origin: string; port: number }> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };

  return { origin: `http://127.0.0.1:${port}`, port };
}

const bridgeDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'external-bridge-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');

  return dir;
};

const HTML = { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'" };

afterEach(() => {
  closers.splice(0).forEach((close) => close());
  servers.splice(0).forEach((server) => (server.closeAllConnections(), server.close()));
});

async function twoApps() {
  const b = await serve((req, res) => {
    if (req.url === '/cookie') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end(`cookie:${req.headers.cookie ?? ''}`);
      return;
    }
    if (req.url === '/login') {
      res.writeHead(200, { ...HTML, 'set-cookie': 'sid=b1; Path=/; Secure; SameSite=None' }).end('<html><head></head><body>b login</body></html>');
      return;
    }
    if (req.url === '/menu') {
      res.writeHead(200, HTML).end('<html><head></head><body><a href="/pricing">pricing</a></body></html>');
      return;
    }
    res.writeHead(200, HTML).end('<html><head></head><body>b home</body></html>');
  });
  const a = await serve((req, res) => {
    if (req.url === '/go') {
      res.writeHead(302, { location: `http://localhost:${b.port}/welcome` }).end();
      return;
    }
    if (req.url === '/away') {
      res.writeHead(302, { location: 'https://third-party.example/x' }).end();
      return;
    }
    res.writeHead(200, HTML).end(`<html><head></head><body><a href="http://localhost:${b.port}/pricing">to b</a><form action="/go" method="post"></form></body></html>`);
  });
  const origins = externalOrigins();
  const pages = externalPages({ bridgeDir, origins });
  closers.push(pages.stop);
  const synced = await pages.sync([`http://localhost:${b.port}/`]);
  const proxyA = await devProxy(a.origin, bridgeDir(), undefined, { externals: origins });
  closers.push(proxyA.close);

  return { a, b, origins, pages, synced, proxyA, proxyB: synced.origins[0].proxy };
}

describe('externalPages', () => {
  it('serves each added origin through its own proxy with the bridge injected', async () => {
    const { proxyB } = await twoApps();

    const page = await fetch(`${proxyB}/`);

    expect(await page.text()).toContain(`${BRIDGE_PATH}bridge.js`);
  });

  it('addresses the controls of an added page so a flow can record and replay on it', async () => {
    const { proxyB, b } = await twoApps();
    void b;

    const page = await (await fetch(`${proxyB}/login`)).text();

    expect(page).not.toContain('data-feega-src');
    const home = await (await fetch(`${proxyB}/menu`)).text();
    expect(home).toContain('<a href="/pricing" data-feega-src="ext:1">');
  });

  it('strips frame blocking headers so the page can sit in a card', async () => {
    const { proxyB } = await twoApps();

    const page = await fetch(`${proxyB}/`);

    expect(page.headers.get('x-frame-options')).toBeNull();
    expect(page.headers.get('content-security-policy')).toBeNull();
  });

  it('moves a redirect from the project into the proxy of an added origin', async () => {
    const { proxyA, proxyB } = await twoApps();

    const reply = await fetch(`${proxyA.url}go`, { redirect: 'manual' });

    expect(reply.headers.get('location')).toBe(`${proxyB}/welcome`);
  });

  it('moves a link and keeps a redirect to an origin nobody added untouched', async () => {
    const { proxyA, proxyB } = await twoApps();

    const page = await (await fetch(proxyA.url)).text();
    const away = await fetch(`${proxyA.url}away`, { redirect: 'manual' });

    expect(page).toContain(`href="${proxyB}/pricing"`);
    expect(away.headers.get('location')).toBe('https://third-party.example/x');
  });

  it('keeps the cookies of an origin in its own jar instead of the browser', async () => {
    const { proxyB } = await twoApps();

    const login = await fetch(`${proxyB}/login`);
    const after = await (await fetch(`${proxyB}/cookie`)).text();

    expect(login.headers.get('set-cookie')).toBeNull();
    expect(after).toBe('cookie:sid=b1');
  });

  it('does not forward cookies from the browser to the origin', async () => {
    const { proxyB } = await twoApps();

    const echoed = await (await fetch(`${proxyB}/cookie`, { headers: { cookie: 'other=1' } })).text();

    expect(echoed).toBe('cookie:');
  });

  it('stops a proxy when its page is removed from the list', async () => {
    const { pages } = await twoApps();

    const synced = await pages.sync([]);

    expect(synced.origins).toEqual([]);
  });

  it('refuses addresses that are not http or https and proxies nothing for them', async () => {
    const pages = externalPages({ bridgeDir, origins: externalOrigins() });
    closers.push(pages.stop);

    const synced = await pages.sync(['file:///etc/passwd', 'ftp://x.example/']);

    expect(synced.origins).toEqual([]);
    expect(synced.refused).toHaveLength(2);
  });

  it('keeps the same proxy when the list is synced again', async () => {
    const { pages, synced, b } = await twoApps();

    const again = await pages.sync([`http://localhost:${b.port}/other`]);

    expect(again.origins[0].proxy).toBe(synced.origins[0].proxy);
  });
});

describe('a hosted origin', () => {
  it('serves a project dev server under the production origin it stands for', async () => {
    const dev = await serve((_req, res) => res.writeHead(200, HTML).end('<html><head></head><body>local app</body></html>'));
    const origins = externalOrigins();
    const pages = externalPages({ bridgeDir, origins, upstreamOf: async (origin) => (origin === 'https://app.example' ? dev.origin : null) });
    closers.push(pages.stop);

    const synced = await pages.sync(['https://app.example/login']);
    const page = await (await fetch(`${synced.origins[0].proxy}/login`)).text();

    expect(synced.origins).toEqual([expect.objectContaining({ id: 'app.example', origin: 'https://app.example' })]);
    expect(page).toContain('local app');
    expect(page).toContain(`${BRIDGE_PATH}bridge.js`);
  });

  it('moves a link to the production origin into the proxy of the local project', async () => {
    const dev = await serve((_req, res) => res.writeHead(200, HTML).end('<html><head></head><body>local app</body></html>'));
    const site = await serve((_req, res) => res.writeHead(200, HTML).end('<html><head></head><body><a href="https://app.example/login">in</a></body></html>'));
    const origins = externalOrigins();
    const pages = externalPages({ bridgeDir, origins, upstreamOf: async (origin) => (origin === 'https://app.example' ? dev.origin : null) });
    closers.push(pages.stop);
    const synced = await pages.sync(['https://app.example/']);
    const front = await devProxy(site.origin, bridgeDir(), undefined, { externals: origins });
    closers.push(front.close);

    const page = await (await fetch(front.url)).text();

    expect(page).toContain(`href="${synced.origins[0].proxy}/login"`);
  });

  it('still proxies the real site when no project stands for the origin', async () => {
    const real = await serve((_req, res) => res.writeHead(200, HTML).end('<html><head></head><body>real</body></html>'));
    const pages = externalPages({ bridgeDir, origins: externalOrigins(), upstreamOf: async () => null });
    closers.push(pages.stop);

    const synced = await pages.sync([`${real.origin}/`]);

    expect(await (await fetch(`${synced.origins[0].proxy}/`)).text()).toContain('real');
  });
});
