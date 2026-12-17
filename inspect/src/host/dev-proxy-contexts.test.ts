import { afterEach, describe, expect, it } from 'vitest';
import { request, createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { listen } from '../../test/fixtures/auth-apps/apps';
import { devProxy } from './dev-proxy';

const open: Array<{ close: () => void }> = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

function echoApp(): Server {
  return createServer((req, res) => {
    if (req.url === '/dashboard') {
      res.writeHead(302, { location: `http://${req.headers.host}/login` }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain' }).end(`cookie:${req.headers.cookie ?? ''}`);
  });
}

async function proxied() {
  const app = echoApp();
  open.push(app);
  const proxy = await devProxy(await listen(app), tmpdir());
  open.push(proxy);
  proxy.jar.set([{ name: 'sid', value: 'synced', path: '/' }]);

  return new URL(proxy.url);
}

function get(preview: URL, path: string, host: string): Promise<{ status: number; body: string; location?: string }> {
  return new Promise((resolve) => {
    request({ host: preview.hostname, port: preview.port, path, headers: { host } }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body, location: res.headers.location }));
    }).end();
  });
}

describe('devProxy contexts', () => {
  it('sends the synced sign-in on the preview address', async () => {
    const preview = await proxied();

    expect((await get(preview, '/', preview.host)).body).toBe('cookie:sid=synced');
  });

  it('sends no synced sign-in on the signed out address', async () => {
    const preview = await proxied();

    expect((await get(preview, '/', `localhost:${preview.port}`)).body).toBe('cookie:');
  });

  it('keeps a redirect on the address it came from', async () => {
    const preview = await proxied();

    const answer = await get(preview, '/dashboard', `localhost:${preview.port}`);

    expect(answer.location).toBe(`http://localhost:${preview.port}/login`);
  });
});
