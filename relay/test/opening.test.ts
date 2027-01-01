import { describe, expect, it, vi } from 'vitest';
import { exports } from 'cloudflare:workers';
import { Audience, verifyToken } from '../../packages/share-protocol/src/token';
import { OPENING_PATH, isPanelPath, openingHtml, panelAsset } from '../src/opening';
import { HOST_VISIT_COOKIE } from '../../packages/share-protocol/src/visitor';
import { SECRET, connectHost, cookieFor, freshSid, nowS, ticketFor, visit, visitorUrl } from './harness';

describe('opening helpers', () => {
  it('recognises known panel assets and rejects unknown paths', () => {
    expect(panelAsset('/panel.js')).toEqual({ type: 'text/javascript', cache: 'no-store' });
    expect(panelAsset('/panel.css')).toEqual({ type: 'text/css', cache: 'no-store' });
    expect(panelAsset('/panel-chunks/chunk-1.js')).toEqual({ type: 'text/javascript', cache: 'no-store' });
    expect(panelAsset('/panel-chunks/font-1.woff2')).toEqual({ type: 'font/woff2', cache: 'no-store' });
    expect(panelAsset('/panel.js.map')).toBeNull();
    expect(panelAsset('/secret')).toBeNull();
    expect(isPanelPath('/')).toBe(true);
    expect(isPanelPath('/panel.js')).toBe(true);
    expect(isPanelPath('/other')).toBe(false);
  });

  it('renders chat layout dark panel html with opening meta and a fresh nonce', () => {
    const first = openingHtml('nonce-one');
    const second = openingHtml('nonce-two');

    expect(first).toContain('data-layout="chat"');
    expect(first).toContain('<meta name="feega-opening" content="1">');
    expect(first).toContain("script-src 'nonce-nonce-one'");
    expect(first).toContain('class="vscode-dark"');
    expect(second).toContain("script-src 'nonce-nonce-two'");
  });
});

describe('auth preserves wait claim', () => {
  it('keeps wait true when exchanging an auth ticket for a visitor cookie', async () => {
    const sid = freshSid();
    const ticket = await ticketFor(sid, { wait: true });
    const response = await exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${ticket}&next=/`), { redirect: 'manual' });
    const setCookie = response.headers.get('set-cookie') ?? '';
    const match = setCookie.match(/=([^;]+)/);
    const verified = await verifyToken(match?.[1] ?? '', SECRET, nowS());

    expect(response.status).toBe(302);
    expect(verified).toMatchObject({ ok: true, claims: { aud: Audience.Visitor, wait: true, sid } });
  });
});

describe('visitor with wait claim while host is away', () => {
  it('serves the panel html on GET / with opening meta and security headers', async () => {
    const sid = freshSid();
    const response = await visit(sid, '/', { wait: true });
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('origin-agent-cluster')).toBe('?1');
    expect(response.headers.get('content-security-policy')).toBe("frame-ancestors 'self' https://oh.feega.app");
    expect(body).toContain('<meta name="feega-opening" content="1">');
    expect(body).toContain('data-layout="chat"');
  });

  it('redirects away as usual on GET / when the token has no wait claim', async () => {
    const sid = freshSid();
    const response = await visit(sid, '/', {}, { headers: { accept: 'text/html' } });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toContain(`/s/${sid}?offline=1`);
  });

  it('redirects away as usual on unknown paths even with wait true', async () => {
    const sid = freshSid();
    const response = await visit(sid, '/about', { wait: true }, { headers: { accept: 'text/html' } });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toContain(`/s/${sid}?offline=1`);
  });

  it('refuses /__feega/opening without a cookie or without wait true', async () => {
    const sid = freshSid();
    const anon = await exports.default.fetch(visitorUrl(sid, OPENING_PATH));
    const noWait = await visit(sid, OPENING_PATH, {});

    expect(anon.status).toBe(401);
    expect(noWait.status).toBe(403);
  });

  it('proxies /__feega/opening with a 60 s opening bearer token and no cookie, even when the host is connected', async () => {
    const sid = freshSid();
    await connectHost(sid);
    let capturedAuth = '';
    let capturedCookie: string | null = null;
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get('authorization') ?? '';
      capturedCookie = headers.get('cookie');

      return new Response(JSON.stringify({ name: 'Demo', steps: [], problem: null, back: '/app/sandbox/tp1?problem=1' }), { status: 200, headers: { 'content-type': 'application/json' } });
    });

    const cookie = await cookieFor(sid, { sub: 'ada', wait: true });
    const response = await exports.default.fetch(visitorUrl(sid, OPENING_PATH), { headers: { cookie: `${HOST_VISIT_COOKIE}=${cookie.split('=')[1]}` } });
    const verified = await verifyToken(capturedAuth.replace('Bearer ', ''), SECRET, nowS());

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(capturedCookie).toBeNull();
    expect(verified).toMatchObject({ ok: true, claims: { aud: Audience.Opening, sid, sub: 'ada' } });
    expect(await response.json()).toMatchObject({ name: 'Demo' });
    vi.unstubAllGlobals();
  });
});
