import { describe, expect, it } from 'vitest';
import { fetchLive, HostPolicy, isPublicHost, previewHtml } from './live-page';

const html = (body: string, status = 200, headers: Record<string, string> = { 'content-type': 'text/html; charset=utf-8' }) => new Response(body, { status, headers });

describe('isPublicHost', () => {
  it('refuses loopback, private and link-local hosts', () => {
    for (const host of ['localhost', '127.0.0.1', '10.0.0.5', '192.168.1.2', '172.16.0.1', '169.254.169.254', '[::1]', 'printer.local', '0.0.0.0']) {
      expect(isPublicHost(host)).toBe(false);
    }
    expect(isPublicHost('cliente.com')).toBe(true);
    expect(isPublicHost('93.184.216.34')).toBe(true);
  });
});

describe('fetchLive', () => {
  it('reads the page of a registered origin', async () => {
    const seen: string[] = [];
    const reply = await fetchLive('https://cliente.com', '/about', HostPolicy.PublicOnly, async (url) => (seen.push(String(url)), html('<p>x</p>')));

    expect(reply).toEqual({ ok: true, html: '<p>x</p>' });
    expect(seen).toEqual(['https://cliente.com/about']);
  });

  it('refuses private hosts without fetching', async () => {
    const reply = await fetchLive('http://127.0.0.1:8080', '/', HostPolicy.PublicOnly, async () => html('secret'));

    expect(reply.ok).toBe(false);
  });

  it('allows private hosts when the policy says so', async () => {
    expect((await fetchLive('http://127.0.0.1:8080', '/', HostPolicy.AnyHost, async () => html('ok'))).ok).toBe(true);
  });

  it('refuses a route that escapes the origin', async () => {
    for (const route of ['//evil.com/x', 'https://evil.com', '/\\evil.com', 'x']) {
      expect((await fetchLive('https://cliente.com', route, HostPolicy.PublicOnly, async () => html('x'))).ok).toBe(false);
    }
  });

  it('follows same-origin redirects and refuses cross-origin ones', async () => {
    const hop = async (url: URL | string) => (String(url).endsWith('/old') ? new Response(null, { status: 301, headers: { location: '/new' } }) : html('new'));
    const away = async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } });

    expect(await fetchLive('https://cliente.com', '/old', HostPolicy.PublicOnly, hop)).toEqual({ ok: true, html: 'new' });
    expect((await fetchLive('https://cliente.com', '/old', HostPolicy.PublicOnly, away)).ok).toBe(false);
  });

  it('refuses non-html answers and oversized pages', async () => {
    expect((await fetchLive('https://cliente.com', '/', HostPolicy.PublicOnly, async () => html('{}', 200, { 'content-type': 'application/json' }))).ok).toBe(false);
    expect((await fetchLive('https://cliente.com', '/', HostPolicy.PublicOnly, async () => html('x'.repeat(3_000_000)))).ok).toBe(false);
    expect((await fetchLive('https://cliente.com', '/', HostPolicy.PublicOnly, async () => html('nope', 404))).ok).toBe(false);
  });
});

describe('previewHtml', () => {
  const PAGE = '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="script-src none"><base href="/x/"><title>t</title></head><body><p>Hi</p></body></html>';

  it('points assets at the real site and injects the runtime', () => {
    const out = previewHtml(PAGE, 'https://cliente.com', '/about', '/studio/runtime.js');

    expect(out).toContain('<base href="https://cliente.com/about">');
    expect(out).toContain('<script src="/studio/runtime.js"></script>');
    expect(out).not.toContain('Content-Security-Policy');
    expect(out).not.toContain('<base href="/x/">');
  });

  it('works on a page with no head', () => {
    expect(previewHtml('<p>Hi</p>', 'https://cliente.com', '/', '/r.js')).toContain('<base href="https://cliente.com/">');
  });
});
