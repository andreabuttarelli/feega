import { describe, expect, it, vi } from 'vitest';
import { exports } from 'cloudflare:workers';
import { Audience, verifyToken } from '../../packages/share-protocol/src/token';
import { MAX_ASK_BYTES, MAX_PICTURE_BYTES, OPENING_ASK_PATH, OPENING_PATH, OPENING_PICTURE_PATH, isPanelPath, lacksPiece, openingHtml, panelAsset } from '../src/opening';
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

  it('takes over only for a panel piece the connected host does not have', () => {
    expect(lacksPiece('/panel-chunks/BoardCanvas-29e91f2a.js', 404)).toBe(true);
    expect(lacksPiece('/panel-chunks/BoardCanvas-29e91f2a.js', 200)).toBe(false);
    expect(lacksPiece('/', 404)).toBe(false);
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

  it('refuses /__feega/ask without cookie, without wait, wrong method, foreign origin, or oversized body', async () => {
    const sid = freshSid();
    const url = visitorUrl(sid, OPENING_ASK_PATH);
    const origin = new URL(url).origin;
    const cookie = await cookieFor(sid, { sub: 'ada', wait: true });
    const cookieHeader = `${HOST_VISIT_COOKIE}=${cookie.split('=')[1]}`;

    expect((await exports.default.fetch(url, { method: 'POST', headers: { origin }, body: '{}' })).status).toBe(401);
    expect((await visit(sid, OPENING_ASK_PATH, {}, { method: 'POST', headers: { origin }, body: '{}' })).status).toBe(403);
    expect((await exports.default.fetch(url, { method: 'GET', headers: { cookie: cookieHeader, origin } })).status).toBe(405);
    expect((await exports.default.fetch(url, { method: 'POST', headers: { cookie: cookieHeader, origin: 'https://evil.example' }, body: '{}' })).status).toBe(403);
    expect((await exports.default.fetch(url, { method: 'POST', headers: { cookie: cookieHeader }, body: '{}' })).status).toBe(403);
    expect((await exports.default.fetch(url, { method: 'POST', headers: { cookie: cookieHeader, origin }, body: 'x'.repeat(MAX_ASK_BYTES + 1) })).status).toBe(413);
  });

  it('streams POST /__feega/picture with an opening bearer token and no cookie', async () => {
    const sid = freshSid();
    const url = visitorUrl(sid, OPENING_PICTURE_PATH);
    const origin = new URL(url).origin;
    let capturedAuth = '';
    let capturedCookie: string | null = null;
    let capturedTarget = '';
    vi.stubGlobal('fetch', async (target: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get('authorization') ?? '';
      capturedCookie = headers.get('cookie');
      capturedTarget = target;

      return new Response(JSON.stringify({ id: 'pic-1', mimeType: 'image/png' }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const cookie = await cookieFor(sid, { sub: 'ada', wait: true });
    const cookieHeader = `${HOST_VISIT_COOKIE}=${cookie.split('=')[1]}`;

    expect((await exports.default.fetch(url, { method: 'POST', headers: { cookie: cookieHeader, origin }, body: 'x' })).status).toBe(200);
    const oversized = await exports.default.fetch(url, { method: 'POST', headers: { cookie: cookieHeader, origin }, body: 'x'.repeat(MAX_PICTURE_BYTES + 1) });
    const response = await exports.default.fetch(url, { method: 'POST', headers: { cookie: cookieHeader, origin, 'content-type': 'image/png' }, body: 'PNG' });
    const verified = await verifyToken(capturedAuth.replace('Bearer ', ''), SECRET, nowS());

    expect(oversized.status).toBe(413);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(capturedCookie).toBeNull();
    expect(capturedTarget).toBe('http://web.test/api/cloud/pictures');
    expect(verified).toMatchObject({ ok: true, claims: { aud: Audience.Opening, sid, sub: 'ada' } });
    vi.unstubAllGlobals();
  });

  it('streams POST /__feega/ask with an opening bearer token, no cache, and no cookie', async () => {
    const sid = freshSid();
    const url = visitorUrl(sid, OPENING_ASK_PATH);
    const origin = new URL(url).origin;
    let capturedAuth = '';
    let capturedCookie: string | null = null;
    let capturedBody = '';
    vi.stubGlobal('fetch', async (_target: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get('authorization') ?? '';
      capturedCookie = headers.get('cookie');
      capturedBody = init?.body ? new TextDecoder().decode(init.body as ArrayBuffer) : '';

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"type":"message_stop"}\n\n'));
          controller.close();
        }
      });

      return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    });

    const cookie = await cookieFor(sid, { sub: 'ada', wait: true });
    const response = await exports.default.fetch(url, {
      method: 'POST',
      headers: {
        cookie: `${HOST_VISIT_COOKIE}=${cookie.split('=')[1]}`,
        origin,
        'content-type': 'application/json'
      },
      body: JSON.stringify({ turns: [{ role: 'user', content: 'hi' }] })
    });
    const verified = await verifyToken(capturedAuth.replace('Bearer ', ''), SECRET, nowS());

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(capturedCookie).toBeNull();
    expect(verified).toMatchObject({ ok: true, claims: { aud: Audience.Opening, sid, sub: 'ada' } });
    expect(JSON.parse(capturedBody)).toEqual({ turns: [{ role: 'user', content: 'hi' }] });
    expect(await response.text()).toBe('data: {"type":"message_stop"}\n\n');
    vi.unstubAllGlobals();
  });
});
