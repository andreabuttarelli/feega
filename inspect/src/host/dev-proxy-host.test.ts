import { afterEach, describe, expect, it } from 'vitest';
import { createServer, request, type IncomingHttpHeaders } from 'node:http';
import { tmpdir } from 'node:os';
import { listen } from '../../test/fixtures/auth-apps/apps';
import { devProxy } from './dev-proxy';

const FORBIDDEN = 403;
const open: Array<{ close: () => void }> = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

async function proxied() {
  const seen: IncomingHttpHeaders[] = [];
  const app = createServer((req, res) => (seen.push(req.headers), res.writeHead(200, { 'content-type': 'text/plain' }).end('app')));
  open.push(app);
  const proxy = await devProxy(await listen(app), tmpdir());
  open.push(proxy);

  return { seen, port: Number(new URL(proxy.url).port) };
}

const send = (port: number, method: string, headers: Record<string, string>) =>
  new Promise<number>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path: '/', headers }, (res) => (res.resume(), resolve(res.statusCode ?? 0)));
    req.on('error', reject);
    req.end();
  });

describe('devProxy and the Host header', () => {
  it('serves the names the preview is reached by', async () => {
    const { port } = await proxied();

    expect(await send(port, 'GET', { host: `127.0.0.1:${port}` })).toBe(200);
    expect(await send(port, 'GET', { host: `localhost:${port}` })).toBe(200);
  });

  it('rejects a foreign Host without calling the app', async () => {
    const { port, seen } = await proxied();

    expect(await send(port, 'GET', { host: `rebind.example:${port}` })).toBe(FORBIDDEN);
    expect(seen).toEqual([]);
  });

  it('rejects a foreign Origin on a state-changing request', async () => {
    const { port, seen } = await proxied();

    expect(await send(port, 'POST', { host: `127.0.0.1:${port}`, origin: 'https://attacker.example' })).toBe(FORBIDDEN);
    expect(seen).toEqual([]);
  });

  it('lets the preview post to itself', async () => {
    const { port } = await proxied();

    expect(await send(port, 'POST', { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}` })).toBe(200);
  });
});
