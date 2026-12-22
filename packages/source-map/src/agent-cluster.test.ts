import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as listen, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { feegaSource } from './vite.ts';

const INDEX = '<!doctype html><html><body><div id="root"></div></body></html>';

let root: string;
let vite: ViteDevServer;
let http: Server;
let origin: string;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'feega-cluster-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'index.html'), INDEX);
  vite = await createServer({ root, configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, plugins: [feegaSource()] });
  http = listen(vite.middlewares).listen(0);
  origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  http.close();
  await vite.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the app in development', () => {
  it('asks for its own agent cluster, apart from the editor', async () => {
    const response = await fetch(`${origin}/`);

    expect(response.headers.get('origin-agent-cluster')).toBe('?1');
  });
});
