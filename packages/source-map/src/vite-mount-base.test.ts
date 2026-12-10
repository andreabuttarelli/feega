import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as listen, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { feegaSource } from './vite.ts';

const PREVIEW_BASE = '/preview/32769/';
const CARD = "export function Card({ label }: { label: string }) { return <h2>{label}</h2>; }\n";
const INDEX = '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';

let root: string;
let vite: ViteDevServer;
let http: Server;
let origin: string;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'feega-mount-base-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'index.html'), INDEX);
  writeFileSync(join(root, 'src/Card.tsx'), CARD);
  writeFileSync(join(root, 'src/main.tsx'), 'export {};\n');
  vite = await createServer({ root, base: PREVIEW_BASE, configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, plugins: [feegaSource()] });
  http = listen(vite.middlewares).listen(0);
  origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  http.close();
  await vite.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the mount routes of an app served under a base, as in Feega Cloud', () => {
  it('serve the mount page at the base', async () => {
    const response = await fetch(`${origin}${PREVIEW_BASE}__feega/mount?file=src/Card.tsx&name=Card`);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('__feega/mount-module.js');
  });

  it('serve the props at the base', async () => {
    const response = await fetch(`${origin}${PREVIEW_BASE}__feega/props?file=src/Card.tsx&name=Card`);

    expect(response.status).toBe(200);
  });

  it('still serve them at the root', async () => {
    const response = await fetch(`${origin}/__feega/mount?file=src/Card.tsx&name=Card`);

    expect(response.status).toBe(200);
  });
});
