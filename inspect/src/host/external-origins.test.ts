import { describe, expect, it } from 'vitest';
import { Refusal, externalOrigins, externalTarget, locationInProxy, pageInProxy } from './external-origins';

describe('externalTarget', () => {
  it('accepts a local dev server on any port', () => {
    expect(externalTarget('http://localhost:4001/pricing?x=1')).toMatchObject({ origin: 'http://localhost:4001', id: 'localhost-4001', path: '/pricing?x=1' });
    expect(externalTarget('127.0.0.1:5000')).toMatchObject({ origin: 'http://127.0.0.1:5000', id: '127.0.0.1-5000' });
  });

  it('accepts an https page and assumes https for a bare host', () => {
    expect(externalTarget('https://www.feega.app/docs')).toMatchObject({ origin: 'https://www.feega.app', id: 'www.feega.app', path: '/docs' });
    expect(externalTarget('feega.app')).toMatchObject({ origin: 'https://feega.app' });
  });

  it('refuses anything that is not http or https', () => {
    expect(externalTarget('file:///etc/passwd')).toMatchObject({ reason: Refusal.NotWeb });
    expect(externalTarget('javascript:alert(1)')).toHaveProperty('reason');
    expect(externalTarget('ftp://host/x')).toMatchObject({ reason: Refusal.NotWeb });
    expect(externalTarget('http://')).toMatchObject({ reason: Refusal.NotAddress });
  });
});

describe('rewriting between registered origins', () => {
  const origins = externalOrigins();
  origins.set('http://localhost:4001', 'http://127.0.0.1:9001');

  it('moves a redirect to a registered origin into its proxy', () => {
    expect(locationInProxy('http://localhost:4001/welcome?a=1#top', origins)).toBe('http://127.0.0.1:9001/welcome?a=1#top');
    expect(locationInProxy('http://127.0.0.1:4001/welcome', origins)).toBe('http://127.0.0.1:9001/welcome');
  });

  it('leaves a redirect to an origin nobody added alone', () => {
    expect(locationInProxy('https://evil.example/x', origins)).toBe('https://evil.example/x');
    expect(locationInProxy('/relative', origins)).toBe('/relative');
    expect(locationInProxy('http://localhost:4002/x', origins)).toBe('http://localhost:4002/x');
  });

  it('moves links and form actions of a page into the proxy', () => {
    expect(pageInProxy('<a href="http://localhost:4001/x">b</a><form action="http://127.0.0.1:4001/go"></form><a href="http://localhost:4002/y">c</a>', origins)).toBe('<a href="http://127.0.0.1:9001/x">b</a><form action="http://127.0.0.1:9001/go"></form><a href="http://localhost:4002/y">c</a>');
  });
});
