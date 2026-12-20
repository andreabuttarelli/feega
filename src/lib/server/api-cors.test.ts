import { describe, expect, it } from 'vitest';
import { corsPreflight, mobileWebOrigins, withCors } from './api-cors';

const API = new URL('https://feega.app/api/v1/me/root');
const ROUTE = new URL('https://feega.app/p/p1/c/c1/assets/a1');

function from(origin: string | null, method = 'GET') {
  return new Request(API, { method, headers: origin ? { origin } : {} });
}

describe('the server answers the native bundles across origins', () => {
  it('a preflight from the Tauri or mobile bundle is allowed, with the bearer header', () => {
    for (const origin of ['tauri://localhost', 'http://tauri.localhost', 'capacitor://localhost']) {
      const answer = corsPreflight(from(origin, 'OPTIONS'), []);
      expect(answer?.status).toBe(204);
      expect(answer?.headers.get('access-control-allow-origin')).toBe(origin);
      expect(answer?.headers.get('access-control-allow-headers')).toContain('authorization');
    }
  });

  it('an origin set for this deployment is allowed too', () => {
    expect(corsPreflight(from('http://localhost:4180', 'OPTIONS'), ['http://localhost:4180'])?.status).toBe(204);
  });

  it('a server route outside /api/v1 answers the bundles too: the canvas still reads some', () => {
    expect(corsPreflight(new Request(ROUTE, { method: 'OPTIONS', headers: { origin: 'tauri://localhost' } }), [])?.status).toBe(204);
  });

  it('any other origin gets nothing extra', () => {
    expect(corsPreflight(from('https://evil.example', 'OPTIONS'), [])).toBeNull();
    expect(withCors(from('https://evil.example'), new Response('{}'), []).headers.get('access-control-allow-origin')).toBeNull();
  });

  it('an allowed answer names the origin and varies on it', () => {
    const answer = withCors(from('tauri://localhost'), new Response('{}'), []);
    expect(answer.headers.get('access-control-allow-origin')).toBe('tauri://localhost');
    expect(answer.headers.get('vary')).toContain('Origin');
  });

  it('never lets a bundle origin send cookies: no credentials, no wildcard', () => {
    const preflight = corsPreflight(from('tauri://localhost', 'OPTIONS'), []);
    const answer = withCors(from('tauri://localhost'), new Response('{}'), []);
    for (const headers of [preflight!.headers, answer.headers]) {
      expect(headers.get('access-control-allow-credentials')).toBeNull();
      expect(headers.get('access-control-allow-origin')).not.toBe('*');
    }
  });
});

describe('the mobile web build reads the API from its own origin', () => {
  const origins = mobileWebOrigins(undefined);

  it('defaults to the local Expo web ports', () => {
    expect(origins).toEqual(['http://localhost:8099', 'http://localhost:8081']);
  });

  it('is set by MOBILE_WEB_ORIGINS when the deployment names its own', () => {
    expect(mobileWebOrigins('https://m.feega.app, http://localhost:8082')).toEqual(['https://m.feega.app', 'http://localhost:8082']);
  });

  it.each(['me/bootstrap', 'projects', 'hosts', 'hosts/h1/attach'])('answers the preflight for %s with the bearer header', (path) => {
    const request = new Request(`https://oh.feega.app/api/v1/${path}`, { method: 'OPTIONS', headers: { origin: 'http://localhost:8099', 'access-control-request-headers': 'authorization,content-type' } });
    const answer = corsPreflight(request, origins);

    expect(answer?.status).toBe(204);
    expect(answer?.headers.get('access-control-allow-origin')).toBe('http://localhost:8099');
    expect(answer?.headers.get('access-control-allow-headers')).toContain('authorization');
    expect(answer?.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('keeps a page on another local port out', () => {
    const request = new Request('https://oh.feega.app/api/v1/projects', { method: 'OPTIONS', headers: { origin: 'http://localhost:3000' } });

    expect(corsPreflight(request, origins)).toBeNull();
  });
});

describe('the landing posts to the public subscribe endpoint across origins', () => {
  const SUBSCRIBE = new URL('https://oh.feega.app/api/v1/updates/subscribe');

  function subscribeFrom(origin: string, method: string) {
    return new Request(SUBSCRIBE, { method, headers: { origin } });
  }

  it('a preflight from the landing answers 204 with POST and content-type only', () => {
    for (const origin of ['https://www.feega.app', 'https://feega.app']) {
      const answer = corsPreflight(subscribeFrom(origin, 'OPTIONS'), []);
      expect(answer?.status).toBe(204);
      expect(answer?.headers.get('access-control-allow-origin')).toBe(origin);
      expect(answer?.headers.get('access-control-allow-methods')).toContain('POST');
      expect(answer?.headers.get('access-control-allow-headers')).toBe('content-type');
      expect(answer?.headers.get('access-control-allow-credentials')).toBeNull();
    }
  });

  it('the POST answer carries the landing origin', () => {
    const answer = withCors(subscribeFrom('https://www.feega.app', 'POST'), new Response(null, { status: 204 }), []);
    expect(answer.headers.get('access-control-allow-origin')).toBe('https://www.feega.app');
  });

  it('another origin gets nothing on the subscribe endpoint', () => {
    expect(corsPreflight(subscribeFrom('https://evil.example', 'OPTIONS'), [])).toBeNull();
  });

  it('the landing gets nothing on any other API route', () => {
    const other = new Request(API, { method: 'OPTIONS', headers: { origin: 'https://www.feega.app' } });
    expect(corsPreflight(other, [])).toBeNull();
    expect(withCors(new Request(API, { headers: { origin: 'https://www.feega.app' } }), new Response('{}'), []).headers.get('access-control-allow-origin')).toBeNull();
  });
});
