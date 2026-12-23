import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { firstBundle } from './first-bundle';

const BUNDLE = '/node_modules/expo-router/entry.bundle?platform=web&dev=true';
const BUNDLE_DELAY_MS = 150;

let server: Server | null = null;

async function serve(page: string, served: string[]): Promise<string> {
  server = createServer((req, res) => {
    served.push(req.url ?? '');
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(page);
      return;
    }
    setTimeout(() => res.writeHead(200, { 'content-type': 'text/javascript' }).end('bundle'), BUNDLE_DELAY_MS);
  });
  await new Promise<void>((listening) => server!.listen(0, '127.0.0.1', listening));

  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}/`;
}

afterEach(() => server?.close());

describe('firstBundle', () => {
  it('returns once the bundle the page preloads has been built', async () => {
    const served: string[] = [];
    const url = await serve(`<html><head><link rel="preload" href="${BUNDLE.replace(/&/g, '&amp;')}" as="script"/></head></html>`, served);
    const begun = Date.now();

    await firstBundle(url);

    expect(served).toEqual(['/', BUNDLE]);
    expect(Date.now() - begun).toBeGreaterThanOrEqual(BUNDLE_DELAY_MS);
  });

  it('asks for a script tag bundle when nothing is preloaded', async () => {
    const served: string[] = [];
    const url = await serve(`<script src="${BUNDLE}" defer></script>`, served);

    await firstBundle(url);

    expect(served).toEqual(['/', BUNDLE]);
  });

  it('does nothing when the page names no bundle', async () => {
    const served: string[] = [];
    const url = await serve('<html></html>', served);

    await firstBundle(url);

    expect(served).toEqual(['/']);
  });

  it('gives up quietly when nothing answers', async () => {
    await expect(firstBundle('http://127.0.0.1:1/')).resolves.toBeUndefined();
  });
});
