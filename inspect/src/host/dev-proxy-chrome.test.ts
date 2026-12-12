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

describe('devProxy login page detection', () => {
  const page = { headers: { accept: 'text/html' } };

  function routedApp(): Server {
    return createServer((req, res) => {
      if (req.url === '/dashboard') {
        res.writeHead(302, { location: '/login?next=/dashboard' }).end();
        return;
      }
      if (req.url === '/private') {
        res.writeHead(401, { 'content-type': 'text/html' }).end('no');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html' }).end('ok');
    });
  }

  async function watched() {
    const made = await previewOf(routedApp());
    const seen: string[] = [];
    made.proxy.onLogin((path) => seen.push(path));

    return { ...made, seen };
  }

  it('tells when a page redirects to a login path', async () => {
    const { url, seen } = await watched();

    await fetch(`${url}/dashboard`, { ...page, redirect: 'manual' });

    expect(seen).toEqual(['/dashboard']);
  });

  it('tells when the page answers 401 or 403', async () => {
    const { url, seen } = await watched();

    await fetch(`${url}/private`, page);

    expect(seen).toEqual(['/private']);
  });

  it('tells when the page is itself a login path', async () => {
    const { url, seen } = await watched();

    await fetch(`${url}/it/login`, page);

    expect(seen).toEqual(['/it/login']);
  });

  it('says nothing for an ordinary page', async () => {
    const { url, seen } = await watched();

    await fetch(`${url}/pricing`, page);

    expect(seen).toEqual([]);
  });

  it('ignores requests that are not page loads, such as API calls answering 401', async () => {
    const { url, seen } = await watched();

    await fetch(`${url}/private`, { headers: { accept: 'application/json' } });
    await fetch(`${url}/private`, { headers: { accept: '*/*', 'sec-fetch-dest': 'script' } });

    expect(seen).toEqual([]);
  });

  it('counts an iframe load, which is how the preview and the Flows cards load', async () => {
    const { url, seen } = await watched();

    await fetch(`${url}/private`, { headers: { accept: '*/*', 'sec-fetch-dest': 'iframe' } });

    expect(seen).toEqual(['/private']);
  });
});
