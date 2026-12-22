import { afterEach, describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { listen } from '../../test/fixtures/auth-apps/apps';
import { devProxy } from './dev-proxy';

const BROWSER_PAGE = '/__feega/browser-sign-in';
const BREAKOUT = '</script><script>alert(1)</script>';
const open: Array<{ close: () => void }> = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

async function browserPage(start: string) {
  const app = createServer((_req, res) => res.end('app'));
  open.push(app);
  const proxy = await devProxy(await listen(app), tmpdir());
  open.push(proxy);

  return fetch(`${new URL(proxy.url).origin}${BROWSER_PAGE}?start=${encodeURIComponent(start)}`);
}

describe('the browser sign-in page', () => {
  it('does not let the start parameter close the script', async () => {
    const html = await (await browserPage(BREAKOUT)).text();

    expect(html).not.toContain(BREAKOUT);
    expect(html).not.toContain('<script>alert');
  });

  it('refuses a start that is not an http page', async () => {
    const html = await (await browserPage('javascript:alert(1)')).text();

    expect(html).not.toContain('javascript:');
  });

  it('sets a strict content security policy', async () => {
    const page = await browserPage('/login');
    const policy = page.headers.get('content-security-policy') ?? '';

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("'unsafe-inline'");
  });

  it('keeps a plain http start', async () => {
    const html = await (await browserPage('http://127.0.0.1:3000/login')).text();

    expect(html).toContain('http://127.0.0.1:3000/login');
  });
});
