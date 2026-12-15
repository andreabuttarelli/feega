import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { cookieApp, listen, oauthApp, provider, SESSION } from '../../test/fixtures/auth-apps/apps';
import { OPEN_EXTERNAL } from '../messages';
import { devProxy } from './dev-proxy';
import { setOauthCookies, setOauthReady, type CarriedCookie } from './oauth-return';

const open: Array<{ close: () => void }> = [];

afterEach(() => {
  open.splice(0).forEach((s) => s.close());
  setOauthCookies(async () => null);
  setOauthReady(() => undefined);
});

async function serve(server: Server): Promise<string> {
  open.push(server);
  return listen(server);
}

async function proxied(upstream: string) {
  const proxy = await devProxy(upstream, tmpdir());
  open.push(proxy);
  return new URL(proxy.url).origin;
}

const noFollow = { redirect: 'manual' } as const;
const document = { accept: 'text/html', 'sec-fetch-dest': 'document' };

describe('devProxy with an app behind a login', () => {
  it('the session cookie is stored for the preview, not for the app host', async () => {
    const preview = await proxied(await serve(cookieApp()));

    const login = await fetch(`${preview}/login`, { ...noFollow, method: 'POST', headers: { origin: preview } });

    expect(login.status).toBe(302);
    expect(login.headers.get('set-cookie')).toBe(`${SESSION}=ok; Path=/; HttpOnly; SameSite=None; Secure`);
  });

  it('a redirect to the app origin stays in the preview', async () => {
    const preview = await proxied(await serve(cookieApp()));

    const home = await fetch(`${preview}/`, noFollow);

    expect(home.headers.get('location')).toBe(`${preview}/login`);
  });

  it('a form posted from the preview passes the app same-origin check', async () => {
    const preview = await proxied(await serve(cookieApp()));

    const login = await fetch(`${preview}/login`, { ...noFollow, method: 'POST', headers: { origin: preview, referer: `${preview}/login` } });

    expect(login.status).toBe(302);
  });

  it('logging out in the app expires the preview cookie', async () => {
    const preview = await proxied(await serve(cookieApp()));

    const logout = await fetch(`${preview}/logout`, { ...noFollow, method: 'POST', headers: { origin: preview, cookie: `${SESSION}=ok` } });

    expect(logout.headers.get('set-cookie')).toBe(`${SESSION}=; Path=/; Max-Age=0; SameSite=None; Secure`);
  });

  it('a redirect to a login provider leaves the provider return address untouched', async () => {
    const auth = await serve(provider());
    const app = await serve(oauthApp(auth));
    const preview = await proxied(app);

    const leave = await fetch(`${preview}/auth`, noFollow);

    expect(leave.headers.get('location')).toBe(`${auth}/authorize?redirect_uri=${encodeURIComponent(`${app}/callback`)}`);
  });

  it('a posted sign-in form stays in the preview and opens the app sign-in page', async () => {
    const app = await serve(postedOAuth('https://provider.test'));
    const preview = await proxied(app);

    const leave = await fetch(`${preview}/login?/github`, { ...noFollow, method: 'POST', headers: { ...document, referer: `${preview}/login`, origin: preview } });
    const html = await leave.text();
    const message = JSON.parse(html.match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');

    expect(leave.status).toBe(200);
    expect(leave.headers.get('location')).toBeNull();
    expect({ ...message, url: startOf(message.url) }).toEqual({ type: OPEN_EXTERNAL, url: `${app}/login` });
    expect(html).toContain('const openNow = true');
    expect(html).toContain('localhost also works for 127.0.0.1');
    expect(html).not.toContain('provider.test');
  });

  it('a posted action opens the sign-in page on a host that accepts connections', async () => {
    const app = await serve(postedOAuth('https://provider.test'));
    const preview = await proxied(app);

    const leave = await fetch(`${preview}/login?/github`, { ...noFollow, method: 'POST', headers: { ...document, referer: `${preview}/login?/github`, origin: preview } });
    const html = await leave.text();
    const message = JSON.parse(html.match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');

    expect(leave.status).toBe(200);
    expect({ ...message, url: startOf(message.url) }).toEqual({ type: OPEN_EXTERNAL, url: `${app}/login` });
    expect(message.url).not.toContain('?/github');
  });

  it('opens localhost when the app listens on ::1 and the recorded host is 127.0.0.1', async () => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
      if (req.method === 'POST' && url.pathname === '/login') {
        res.writeHead(303, { location: `https://provider.test/authorize?redirect_to=${encodeURIComponent(`http://${req.headers.host}/auth/callback`)}` }).end();
        return;
      }
      res.writeHead(200, { 'content-type': 'text/plain' }).end('login');
    });
    open.push(server);
    await new Promise<void>((resolve) => server.listen(0, '::1', () => resolve()));
    const port = (server.address() as AddressInfo).port;
    const preview = await proxied(`http://127.0.0.1:${port}`);

    const leave = await fetch(`${preview}/login?/github`, { ...noFollow, method: 'POST', headers: { ...document, referer: `${preview}/login?/github`, origin: preview } });
    const html = await leave.text();
    const message = JSON.parse(html.match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');

    expect(leave.status).toBe(200);
    expect({ ...message, url: startOf(message.url) }).toEqual({ type: OPEN_EXTERNAL, url: `http://localhost:${port}/login` });
  });

  it('a posted sign-in without a document header still stays in the preview', async () => {
    const app = await serve(postedOAuth('https://provider.test'));
    const preview = await proxied(app);

    const leave = await fetch(`${preview}/login?/github`, { ...noFollow, method: 'POST', headers: { referer: `${preview}/login`, origin: preview } });
    const html = await leave.text();

    expect(leave.status).toBe(200);
    expect(leave.headers.get('location')).toBeNull();
    expect(html).toContain('const openNow = true');
    expect(html).not.toContain('provider.test');
  });

  it('a document redirect to a login provider stays in the preview until the sign-in button', async () => {
    const app = await serve(remoteOAuth('https://provider.test'));
    const preview = await proxied(app);

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: { ...document, referer: `${preview}/login` } });
    const html = await leave.text();
    const message = JSON.parse(html.match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');

    expect(leave.status).toBe(200);
    expect(leave.headers.get('location')).toBeNull();
    expect({ ...message, url: startOf(message.url) }).toEqual({ type: OPEN_EXTERNAL, url: `${app}/auth` });
    expect(html).toContain('const openNow = false');
    expect(html).toContain('href="/login"');
    expect(html).not.toContain('52847');
  });

  it('a document redirect back to the app stays inside the preview', async () => {
    const preview = await proxied(await serve(cookieApp()));

    const home = await fetch(`${preview}/`, { ...noFollow, headers: document });

    expect(home.status).toBe(302);
    expect(home.headers.get('location')).toBe(`${preview}/login`);
  });

  it('a Supabase-style code exchange keeps the app redirect and signs the preview in', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    const held: CarriedCookie[] = [];
    setOauthCookies(async () => held);

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const opened = JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');
    held.push(...(await browserSignsIn(startOf(opened.url))));
    const next = await signedIn(preview);

    expect(startOf(opened.url)).toBe(`${app}/auth`);
    expect(next).toContain('sid=ok');
  });

  it('signs the preview in when the browser finishes, even if the waiting page never asks', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    const held: CarriedCookie[] = [];
    setOauthCookies(async () => held);
    const ready = new Promise<void>((resolve) => setOauthReady(resolve));

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const opened = JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');
    held.push(...(await browserSignsIn(startOf(opened.url))));

    await ready;
    expect(await fetch(`${preview}/`).then((response) => response.text())).toContain('sid=ok');
  });

  it('carries a session the browser already had, without calling the sign-in finished', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    setOauthCookies(async () => [{ name: 'sid', value: 'ok', path: '/' }]);
    let reloads = 0;
    setOauthReady(() => void reloads++);

    await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    await new Promise((resolve) => setTimeout(resolve, 1500));

    expect(reloads).toBe(0);
    expect(await fetch(`${preview}/`).then((response) => response.text())).toContain('sid=ok');
  });

  it('keeps the page loading when the browser holds more cookies than a request can carry', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    const pile = Array.from({ length: 40 }, (_, i) => ({ name: `other-app-${i}`, value: 'x'.repeat(800), path: '/' }));
    setOauthCookies(async () => [...pile, { name: 'sid', value: 'ok', path: '/' }]);

    await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const page = await fetch(`${preview}/`);

    expect(page.status).toBe(200);
  });

  it('signs the preview in from the Feega page in the browser, as soon as the new cookies show up', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    let reloads = 0;
    setOauthReady(() => void reloads++);

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const opened = JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');
    const page = new URL(opened.url);
    const before = { cookie: 'theme=dark' };
    const shown = await fetch(page, { headers: before }).then((response) => response.text());
    const poll = new URL(JSON.parse(shown.match(/const poll = (".*?");/)?.[1] ?? '""'), page);
    const unchanged = await fetch(poll, { headers: before });
    const changed = await fetch(poll, { headers: { cookie: 'theme=dark; sid=ok' } });

    expect(page.port).toBe(new URL(preview).port);
    expect(page.searchParams.get('start')).toBe(`${app}/auth`);
    expect(shown).toContain(`${app}/auth`);
    expect(unchanged.status).toBe(204);
    expect(changed.status).toBe(200);
    expect(reloads).toBe(1);
    expect(await fetch(`${preview}/`).then((response) => response.text())).toContain('sid=ok');
  });

  it('carries the new session even when the browser holds more old cookies than a request can carry', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    const pile = Array.from({ length: 12 }, (_, i) => `old-${i}=${'x'.repeat(800)}`).join('; ');
    setOauthCookies(async () => [{ name: 'sid', value: 'stale', path: '/' }, ...cookiesIn(pile)]);

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const page = new URL(JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null').url);
    const shown = await fetch(page, { headers: { cookie: pile } }).then((response) => response.text());
    const poll = new URL(JSON.parse(shown.match(/const poll = (".*?");/)?.[1] ?? '""'), page);
    await fetch(poll, { headers: { cookie: `${pile}; sid=ok` } });

    expect(await fetch(`${preview}/`).then((response) => response.text())).toContain('sid=ok');
  });

  it('keeps following the browser after the first new cookie, until the session arrives', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    let reloads = 0;
    setOauthReady(() => void reloads++);

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const page = new URL(JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null').url);
    const shown = await fetch(page, { headers: { cookie: 'theme=dark' } }).then((response) => response.text());
    const poll = new URL(JSON.parse(shown.match(/const poll = (".*?");/)?.[1] ?? '""'), page);
    await fetch(poll, { headers: { cookie: 'theme=dark; verifier=1' } });
    await fetch(poll, { headers: { cookie: 'theme=dark; verifier=1; sid=ok' } });

    expect(reloads).toBe(2);
    expect(shown).not.toMatch(/if \(res && res\.status === 200\) \{[^}]*return;/);
    expect(await fetch(`${preview}/`).then((response) => response.text())).toContain('sid=ok');
  });

  it('does not call the sign-in finished when a cookie only goes away', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const page = new URL(JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null').url);
    const shown = await fetch(page, { headers: { cookie: 'theme=dark; signed_in=1' } }).then((response) => response.text());
    const poll = new URL(JSON.parse(shown.match(/const poll = (".*?");/)?.[1] ?? '""'), page);
    const signedOut = await fetch(poll, { headers: { cookie: 'theme=dark' } });
    const signedIn = await fetch(poll, { headers: { cookie: 'theme=dark; sid=ok' } });

    expect(signedOut.status).toBe(204);
    expect(signedIn.status).toBe(200);
  });

  it('does not call the sign-in finished because another browser profile has other cookies', async () => {
    const app = await serve(pkceApp());
    const preview = await proxied(app);
    let reloads = 0;
    setOauthReady(() => void reloads++);

    const leave = await fetch(`${preview}/auth`, { ...noFollow, headers: document });
    const page = new URL(JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null').url);
    const first = await fetch(page, { headers: { cookie: 'theme=dark' } }).then((response) => response.text());
    const second = await fetch(page, { headers: { cookie: 'other=profile' } }).then((response) => response.text());
    const pollOf = (html: string) => new URL(html.match(/const poll = (".*?");/)?.[1] ? JSON.parse(html.match(/const poll = (".*?");/)![1]) : '', page);
    const firstPoll = await fetch(pollOf(first), { headers: { cookie: 'theme=dark' } });
    const secondPoll = await fetch(pollOf(second), { headers: { cookie: 'other=profile' } });

    expect(firstPoll.status).toBe(204);
    expect(secondPoll.status).toBe(204);
    expect(reloads).toBe(0);
  });

  it('a generic provider redirect keeps the app callback and signs the preview in', async () => {
    const app = await serve(genericOAuth('https://provider.test'));
    const preview = await proxied(app);
    const held: CarriedCookie[] = [];
    setOauthCookies(async () => held);

    const leave = await fetch(`${preview}/login`, { ...noFollow, headers: document });
    const opened = JSON.parse((await leave.text()).match(/postMessage\((\{.*?\})/)?.[1] ?? 'null');
    const started = await browserLocation(startOf(opened.url));
    const redirect = new URL(started.headers.get('location') ?? '', startOf(opened.url)).searchParams.get('redirect_uri');
    held.push(...(await browserSignsIn(startOf(opened.url))));
    const next = await signedIn(preview);

    expect(startOf(opened.url)).toBe(`${app}/login`);
    expect(redirect).toBe(`${app}/callback`);
    expect(next).toContain('sid=ok');
  });
});

function cookiesIn(header: string) {
  return header.split('; ').map((pair) => ({ name: pair.split('=')[0], value: pair.slice(pair.indexOf('=') + 1), path: '/' }));
}

function startOf(url: string): string {
  return new URL(url).searchParams.get('start') ?? url;
}

async function browserLocation(url: string) {
  return fetch(url, { ...noFollow });
}

async function browserSignsIn(start: string): Promise<CarriedCookie[]> {
  const jar = new Map<string, string>();
  let url = start;
  for (let hop = 0; hop < 6; hop++) {
    const response = await fetch(url, { ...noFollow, headers: { cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; ') } });
    for (const raw of response.headers.getSetCookie()) {
      const pair = raw.split(';')[0] ?? '';
      const eq = pair.indexOf('=');
      if (eq > 0) {
        jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
      }
    }
    const location = response.headers.get('location');
    if (!location) {
      break;
    }
    const next = new URL(location, url);
    if (next.hostname === 'provider.test') {
      url = `${next.searchParams.get('redirect_uri')}?code=granted`;
      continue;
    }
    url = next.toString();
  }

  return [...jar].map(([name, value]) => ({ name, value, path: '/' }));
}

async function signedIn(preview: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const wait = await fetch(`${preview}/__feega/oauth-wait`);
    if (wait.status === 200) {
      return fetch(`${preview}${await wait.text()}`).then((response) => response.text());
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  return '';
}

function postedOAuth(providerUrl: string): Server {
  return createServer((req, res) => {
    const host = `http://${req.headers.host}`;
    const url = new URL(req.url ?? '/', host);
    if (req.method === 'POST' && url.pathname === '/login') {
      res.writeHead(303, { location: `${providerUrl}/authorize?redirect_to=${encodeURIComponent(`${host}/auth/callback`)}` }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain' }).end('login');
  });
}

function remoteOAuth(providerUrl: string): Server {
  return createServer((req, res) => {
    const host = `http://${req.headers.host}`;
    if (new URL(req.url ?? '/', host).pathname === '/auth') {
      res.writeHead(302, { location: `${providerUrl}/authorize?redirect_uri=${encodeURIComponent(`${host}/callback`)}` }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain' }).end('home');
  });
}

function pkceApp(): Server {
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    if (url.pathname === '/auth') {
      res.writeHead(302, { location: `https://provider.test/authorize?redirect_uri=${encodeURIComponent(`http://${req.headers.host}/callback`)}`, 'set-cookie': 'verifier=secret; Path=/; HttpOnly' }).end();
      return;
    }
    if (url.pathname === '/callback') {
      const ok = (req.headers.cookie ?? '').includes('verifier=secret') && url.searchParams.get('code') === 'granted';
      res.writeHead(ok ? 302 : 401, { ...(ok ? { location: '/', 'set-cookie': 'sid=ok; Path=/' } : {}) }).end(ok ? '' : 'no');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain' }).end(req.headers.cookie ?? '');
  });
}

function genericOAuth(providerUrl: string): Server {
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    if (url.pathname === '/login') {
      res.writeHead(302, { location: `${providerUrl}/authorize?redirect_uri=${encodeURIComponent(`http://${req.headers.host}/callback`)}` }).end();
      return;
    }
    if (url.pathname === '/callback' && url.searchParams.get('code') === 'granted') {
      res.writeHead(302, { location: '/', 'set-cookie': 'sid=ok; Path=/' }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain' }).end(req.headers.cookie ?? '');
  });
}
