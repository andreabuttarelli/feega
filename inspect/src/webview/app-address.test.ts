import { describe, expect, it } from 'vitest';
import { BrowserWhere, browserUrlOf, pageUrlOf, routeOf } from './app-address';

describe('an app served at the root', () => {
  const app = 'http://127.0.0.1:5173/';

  it('opens a route at that path', () => {
    expect(pageUrlOf('/about?x=1', app)).toBe('http://127.0.0.1:5173/about?x=1');
  });

  it('reports the path as the route', () => {
    expect(routeOf('/about', app)).toBe('/about');
  });
});

describe('an app served under a path prefix', () => {
  const app = 'http://localhost:4700/preview/5173/';

  it('opens a route under the prefix', () => {
    expect(pageUrlOf('/', app)).toBe('http://localhost:4700/preview/5173/');
    expect(pageUrlOf('/blog/post', app)).toBe('http://localhost:4700/preview/5173/blog/post');
  });

  it('reports the path without the prefix', () => {
    expect(routeOf('/preview/5173/blog/post', app)).toBe('/blog/post');
    expect(routeOf('/preview/5173/', app)).toBe('/');
    expect(routeOf('/preview/5173', app)).toBe('/');
  });

  it('keeps a path outside the prefix as it is', () => {
    expect(routeOf('/elsewhere', app)).toBe('/elsewhere');
  });
});

describe('the page to open in a browser', () => {
  const internal = 'https://oh.feega.app/preview/5173/';
  const route = '/logo';

  it('is the dev server page when the editor runs on this machine', () => {
    expect(browserUrlOf({ where: BrowserWhere.Local, route, app: 'http://127.0.0.1:5173/', client: null, link: null })).toBe('http://127.0.0.1:5173/logo');
  });

  it('is the client preview in Cloud', () => {
    expect(browserUrlOf({ where: BrowserWhere.Cloud, route, app: internal, client: 'https://oh.feega.app/p/abc/', link: 'https://relay.feega.app/s/xyz/' })).toBe('https://oh.feega.app/p/abc/logo');
  });

  it('is the share link in Cloud without a client preview', () => {
    expect(browserUrlOf({ where: BrowserWhere.Cloud, route, app: internal, client: null, link: 'https://relay.feega.app/s/xyz/' })).toBe('https://relay.feega.app/s/xyz/logo');
  });

  it('falls back to the app address in Cloud with nothing public', () => {
    expect(browserUrlOf({ where: BrowserWhere.Cloud, route, app: internal, client: null, link: null })).toBe('https://oh.feega.app/preview/5173/logo');
  });
});
