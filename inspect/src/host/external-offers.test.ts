import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { factsOf } from './dev-server';
import { externalOffers, portIsOpen } from './external-offers';

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'feega-ext-offers-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  return root;
}

const manifest = (name: string, deps: Record<string, string>) => JSON.stringify({ name, scripts: { dev: 'x' }, dependencies: deps });

const MONOREPO = {
  'package.json': '{"private":true}',
  'apps/web/package.json': manifest('@acme/web', { '@sveltejs/kit': '2' }),
  'apps/landing/package.json': manifest('@acme/landing', { astro: '5' })
};

describe('external page offers', () => {
  it('offers sibling apps that are running, named after their package', async () => {
    const root = repo(MONOREPO);

    const offers = await externalOffers(root, await factsOf(root), [], async (port) => port === 4321);

    expect(offers).toEqual([{ name: '@acme/landing', url: 'http://localhost:4321/' }]);
  });

  it('leaves out the ports the project already uses', async () => {
    const root = repo(MONOREPO);

    const offers = await externalOffers(root, await factsOf(root), [5173, 4321], async () => true);

    expect(offers.map((one) => one.url)).not.toContain('http://localhost:5173/');
    expect(offers.map((one) => one.url)).not.toContain('http://localhost:4321/');
  });

  it('finds a dev server that nothing in the workspace explains', async () => {
    const root = repo(MONOREPO);

    const offers = await externalOffers(root, await factsOf(root), [], async (port) => port === 8080);

    expect(offers).toEqual([{ name: 'localhost:8080', url: 'http://localhost:8080/' }]);
  });
});

describe('portIsOpen', () => {
  it('tells a listening port from a closed one', async () => {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as { port: number };

    expect(await portIsOpen(port)).toBe(true);
    await new Promise((resolve) => server.close(resolve));
    expect(await portIsOpen(port)).toBe(false);
  });
});
