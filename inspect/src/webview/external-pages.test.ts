import { beforeEach, describe, expect, it } from 'vitest';
import { crossOrigin, externalLabel, externalRoute, externalRows, externalUrlOf, hostedRoute, routeFromFrame, setExternalOrigins, setHostedHosts, splitExternal } from './external-pages';
import { pageUrlOf, routeOf } from './app-address';

const B = { id: 'localhost-4001', origin: 'http://localhost:4001', proxy: 'http://127.0.0.1:9001' };

beforeEach(() => setExternalOrigins([B]));

describe('external routes', () => {
  it('names a page of another origin by the origin and the path', () => {
    expect(externalRoute('http://localhost:4001/pricing?plan=pro#top')).toBe('/@localhost-4001/pricing?plan=pro');
    expect(externalRoute('https://www.feega.app')).toBe('/@www.feega.app/');
    expect(externalRoute('file:///etc/passwd')).toBeNull();
  });

  it('splits a route back into the origin and the path', () => {
    expect(splitExternal('/@localhost-4001/pricing?x=1')).toEqual({ id: 'localhost-4001', path: '/pricing?x=1' });
    expect(splitExternal('/@localhost-4001')).toEqual({ id: 'localhost-4001', path: '/' });
    expect(splitExternal('/pricing')).toBeNull();
  });

  it('opens an external route through the proxy of its origin', () => {
    expect(externalUrlOf('/@localhost-4001/pricing')).toBe('http://127.0.0.1:9001/pricing');
    expect(externalUrlOf('/@unknown/pricing')).toBeNull();
    expect(pageUrlOf('/@localhost-4001/pricing', 'http://127.0.0.1:5000/')).toBe('http://127.0.0.1:9001/pricing');
    expect(pageUrlOf('/pricing', 'http://127.0.0.1:5000/')).toBe('http://127.0.0.1:5000/pricing');
  });

  it('keeps an external route as it is when stripping the project prefix', () => {
    expect(routeOf('/@localhost-4001/pricing', 'http://127.0.0.1:5000/app')).toBe('/@localhost-4001/pricing');
  });

  it('turns a path reported by a frame into the route of the origin it came from', () => {
    expect(routeFromFrame('http://127.0.0.1:9001', '/welcome')).toBe('/@localhost-4001/welcome');
    expect(routeFromFrame('http://127.0.0.1:5000', '/welcome')).toBe('/welcome');
  });

  it('tells a journey that changes origin', () => {
    expect(crossOrigin('/pricing', '/@localhost-4001/welcome')).toBe(true);
    expect(crossOrigin('/@localhost-4001/a', '/@localhost-4001/b')).toBe(false);
    expect(crossOrigin('/a', '/b')).toBe(false);
  });

  it('labels a card with its host', () => {
    expect(externalLabel('/@localhost-4001/pricing')).toBe('localhost:4001/pricing');
    expect(externalLabel('/@localhost-4001/')).toBe('localhost:4001');
  });

  it('draws a row per listed page whose origin is served', () => {
    const rows = externalRows(['http://localhost:4001/', 'http://localhost:4001/pricing', 'http://localhost:4002/'], [B]);

    expect(rows.map((row) => row.route)).toEqual(['/@localhost-4001/', '/@localhost-4001/pricing']);
  });
});

describe('hosted routes', () => {
  const APP = { id: 'app.example', origin: 'https://app.example', proxy: 'http://127.0.0.1:9002' };

  beforeEach(() => {
    setExternalOrigins([B, APP]);
    setHostedHosts(['app.example']);
  });

  it('turns a page of a production host that a project stands for into its route', () => {
    expect(hostedRoute('https://app.example/login?next=1#top')).toBe('/@app.example/login?next=1');
  });

  it('leaves a site no project stands for alone, even when it is proxied', () => {
    expect(hostedRoute('http://localhost:4001/pricing')).toBeNull();
    expect(hostedRoute('https://stripe.com/pay')).toBeNull();
  });

  it('waits until the project behind the host is served', () => {
    setExternalOrigins([B]);

    expect(hostedRoute('https://app.example/login')).toBeNull();
  });

  it('ignores a route that is already a route', () => {
    expect(hostedRoute('/@app.example/login')).toBeNull();
  });
});
