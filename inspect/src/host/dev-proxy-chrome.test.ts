import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { listen } from '../../test/fixtures/auth-apps/apps';
import { devProxy } from './dev-proxy';

const open: Array<{ close: () => void }> = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

function echoApp(setCookie?: string): Server {
  return createServer((req, res) => res.writeHead(200, { 'content-type': 'text/plain', ...(setCookie ? { 'set-cookie': setCookie } : {}) }).end(req.headers.cookie ?? ''));
}

async function previewOf(app: Server) {
  open.push(app);
  const proxy = await devProxy(await listen(app), tmpdir());
  open.push(proxy);

  return { proxy, url: new URL(proxy.url).origin };
}

describe('devProxy with imported cookies', () => {
  it('sends them upstream', async () => {
    const { proxy, url } = await previewOf(echoApp());
    proxy.jar.set([{ name: 'sid', value: 'chrome', path: '/' }]);

    expect(await (await fetch(`${url}/`)).text()).toBe('sid=chrome');
  });

  it('sends nothing before the user asks', async () => {
    const { url } = await previewOf(echoApp());

    expect(await (await fetch(`${url}/`)).text()).toBe('');
  });

  it('adds them to the cookies the preview already holds', async () => {
    const { proxy, url } = await previewOf(echoApp());
    proxy.jar.set([{ name: 'sid', value: 'chrome', path: '/' }]);

    expect(await (await fetch(`${url}/`, { headers: { cookie: 'theme=dark' } })).text()).toBe('theme=dark; sid=chrome');
  });

  it('a cookie the app set itself wins over the imported one', async () => {
    const { proxy, url } = await previewOf(echoApp());
    proxy.jar.set([{ name: 'sid', value: 'chrome', path: '/' }]);

    expect(await (await fetch(`${url}/`, { headers: { cookie: 'sid=app' } })).text()).toBe('sid=app');
  });

  it('stops sending a cookie once the app replaces or expires it', async () => {
    const { proxy, url } = await previewOf(echoApp('sid=; Max-Age=0; Path=/'));
    proxy.jar.set([{ name: 'sid', value: 'chrome', path: '/' }]);

    await fetch(`${url}/logout`);

    expect(await (await fetch(`${url}/`)).text()).toBe('');
  });

  it('sends only the cookies of the requested path', async () => {
    const { proxy, url } = await previewOf(echoApp());
    proxy.jar.set([{ name: 'admin', value: '1', path: '/admin' }, { name: 'all', value: '2', path: '/' }]);

    expect(await (await fetch(`${url}/admin/users`)).text()).toBe('admin=1; all=2');
    expect(await (await fetch(`${url}/public`)).text()).toBe('all=2');
  });

  it('forgets everything on clear', async () => {
    const { proxy, url } = await previewOf(echoApp());
    proxy.jar.set([{ name: 'sid', value: 'chrome', path: '/' }]);

    proxy.jar.clear();

    expect(await (await fetch(`${url}/`)).text()).toBe('');
  });
});
