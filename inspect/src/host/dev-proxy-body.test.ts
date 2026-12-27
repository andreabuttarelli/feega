import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { devProxy } from './dev-proxy';

const BODY = Buffer.alloc(4 * 1024 * 1024);
const CANCELLED = 12;
const PROXY = fileURLToPath(new URL('./dev-proxy.ts', import.meta.url));
const IN_BUN = `
const { heapStats } = await import('bun:jsc');
const { devProxy } = await import(process.env.PROXY);
console.log((await devProxy(process.env.APP, process.env.BRIDGE)).url);
process.stdin.on('data', () => (Bun.gc(true), console.log(heapStats().extraMemorySize)));`;
const hasBun = spawnSync('bun', ['--version']).status === 0;

const undo: (() => void)[] = [];

afterEach(() => undo.splice(0).forEach((step) => step()));

async function appWithVideo() {
  let asked = 0;
  let open = 0;
  const server = createServer((_request, response) => {
    asked++;
    open++;
    response.on('close', () => open--);
    response.writeHead(200, { 'content-type': 'video/mp4', 'content-length': BODY.length }).end(BODY);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  undo.push(() => (server.closeAllConnections(), server.close()));

  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, asked: () => asked, open: () => open };
}

const cancelled = (proxy: string) =>
  new Promise<void>((done) => {
    const { host, hostname, port } = new URL(proxy);
    const page = connect(Number(port), hostname);
    page.on('error', () => undefined);
    page.on('close', () => done());
    page.once('data', () => page.destroy());
    page.write(`GET /film.mp4 HTTP/1.1\r\nHost: ${host}\r\n\r\n`);
  });

async function cancelMany(proxy: string) {
  for (let done = 0; done < CANCELLED; done++) {
    await cancelled(proxy);
  }
}

it.skipIf(!hasBun)('keeps nothing of the bodies a page cancelled, in Bun', async () => {
  const app = await appWithVideo();
  const host = spawn('bun', ['-e', IN_BUN], { env: { ...process.env, PROXY, APP: app.url, BRIDGE: tmpdir() }, stdio: ['pipe', 'pipe', 'inherit'] });
  undo.push(() => void host.kill());
  const said = () => new Promise<string>((resolve) => host.stdout.once('data', (line) => resolve(String(line).trim())));
  const kept = async () => {
    const answer = said();
    host.stdin.write('\n');

    return Number(await answer);
  };

  await cancelMany(await said());

  expect(app.asked()).toBe(CANCELLED);
  await expect.poll(kept, { timeout: 8000, interval: 300 }).toBeLessThan(BODY.length * 2);
}, 20_000);

it('lets go of the dev server when a page cancels, in Node', async () => {
  const app = await appWithVideo();
  const proxy = await devProxy(app.url, tmpdir());
  undo.push(proxy.close);

  await cancelMany(proxy.url);

  await expect.poll(app.open, { timeout: 4000 }).toBe(0);
});
