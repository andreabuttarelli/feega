import { afterEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { listen } from '../../test/fixtures/auth-apps/apps';
import { devProxy } from './dev-proxy';

const open: Array<{ close: () => void }> = [];

afterEach(() => void open.splice(0).forEach((s) => s.close()));

function csrfApp(): Server {
  let issued = 0;
  return createServer((req, res) => {
    const sent = /csrf=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
    if (req.method === 'GET') {
      const token = sent ?? `t${++issued}`;
      res.writeHead(200, { 'content-type': 'text/html', ...(sent ? {} : { 'set-cookie': `csrf=${token}; Path=/; HttpOnly; SameSite=Lax` }) }).end(`<form method="post"><input name="csrfToken" value="${token}"></form>`);
      return;
    }
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const posted = new URLSearchParams(body).get('csrfToken');
      res.writeHead(posted && posted === sent ? 200 : 403).end(posted === sent ? 'ok' : 'csrf');
    });
  });
}

class Browser {
  private cookies = new Map<string, string>();

  async go(url: string, init: RequestInit = {}) {
    const response = await fetch(url, { ...init, redirect: 'manual', headers: { ...(init.headers as Record<string, string>), accept: 'text/html', 'sec-fetch-dest': 'iframe', cookie: [...this.cookies].map(([n, v]) => `${n}=${v}`).join('; ') } });
    for (const raw of response.headers.getSetCookie()) {
      const pair = raw.split(';')[0] ?? '';
      this.cookies.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
    }
    return response;
  }
}

async function postForm(browser: Browser, preview: string) {
  const page = await (await browser.go(`${preview}/signin`)).text();
  const token = /value="([^"]+)"/.exec(page)?.[1] ?? '';
  return browser.go(`${preview}/signin`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: preview }, body: `csrfToken=${token}` });
}

describe('an app that checks a CSRF cookie against its form', () => {
  it('accepts the form posted from the preview', async () => {
    const app = csrfApp();
    open.push(app);
    const proxy = await devProxy(await listen(app), tmpdir());
    open.push(proxy);
    const preview = new URL(proxy.url).origin;

    await postForm(new Browser(), preview);
    const second = await postForm(new Browser(), preview);

    expect(second.status).toBe(200);
  });

  it('keeps a form that posts to the app address inside the preview', async () => {
    const app = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(`<form action="http://${req.headers.host}/signin" method="post"></form><a href="http://${req.headers.host}/x">x</a>`));
    open.push(app);
    const proxy = await devProxy(await listen(app), tmpdir());
    open.push(proxy);
    const preview = new URL(proxy.url).origin;

    const page = await (await new Browser().go(`${preview}/`)).text();

    expect(page).toContain(`action="${preview}/signin"`);
    expect(page).toContain(`href="${preview}/x"`);
  });
});
