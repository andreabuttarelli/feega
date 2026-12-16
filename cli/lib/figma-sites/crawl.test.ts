import { describe, expect, it } from 'vitest';
import { crawl } from './crawl';
import { Screen, type Asset, type Crawler, type Visit, type Visited } from './ports';

const ORIGIN = 'https://site.figma.site';
const NO_PAUSE = async () => undefined;

const html = (body: string) => `<html><body>${body}</body></html>`;

const pageOf = (over: Partial<Visited> = {}): Visited => ({ status: 200, finalUrl: '', served: html('<p>x</p>'), rendered: html('<p>x</p>'), text: 'content', links: [], ...over });

type Site = { pages: Record<string, Partial<Visited>>; menu?: Record<string, string[]>; files?: Record<string, string>; bundles?: Record<string, string> };

function fakeCrawler(site: Site): Crawler {
  const captured = new Map<string, Asset>(Object.entries(site.bundles ?? {}).map(([url, js]) => [url, { body: Buffer.from(js), contentType: 'text/javascript' }]));

  return {
    visit: async (url, screen): Promise<Visit> => {
      const path = url.replace(ORIGIN, '') || '/';
      const spec = site.pages[path];
      if (!spec) {
        return { ok: true, page: pageOf({ status: 404, finalUrl: url }) };
      }

      return { ok: true, page: pageOf({ finalUrl: url, ...spec, links: screen === Screen.Desktop ? (spec.links ?? []) : [] }) };
    },
    menuLinks: async (url) => site.menu?.[url.replace(ORIGIN, '') || '/'] ?? [],
    get: async (url) => (site.files?.[url] ? { body: Buffer.from(site.files[url]), contentType: 'application/xml' } : null),
    captured: () => captured,
    absent: () => new Set()
  };
}

const run = (site: Site, limit = 20) => {
  const lines: string[] = [];

  return crawl(fakeCrawler(site), { startUrl: `${ORIGIN}/`, limit, pause: NO_PAUSE, say: (line) => lines.push(line) });
};

describe('crawl', () => {
  it('follows links, the sitemap and menus that open at phone width', async () => {
    const site: Site = {
      pages: { '/': { links: [`${ORIGIN}/a`] }, '/a': {}, '/b': {}, '/c': {} },
      menu: { '/': [`${ORIGIN}/c`] },
      files: { [`${ORIGIN}/sitemap.xml`]: `<urlset><url><loc>${ORIGIN}/b</loc></url></urlset>` }
    };

    const result = await run(site);

    expect(result.docs.map((doc) => doc.route).sort()).toEqual(['/', '/a', '/b', '/c']);
    expect(result.found.find((f) => f.url === `${ORIGIN}/c`)?.via).toBe('menu');
    expect(result.unreachable).toEqual([]);
  });

  it('reports a route that answers with an error and keeps going', async () => {
    const result = await run({ pages: { '/': { links: [`${ORIGIN}/gone`, `${ORIGIN}/a`] }, '/a': {} } });

    expect(result.docs.map((doc) => doc.route)).toEqual(['/', '/a']);
    expect(result.unreachable).toEqual([{ url: `${ORIGIN}/gone`, why: 'HTTP 404' }]);
  });

  it('drops a route found only in a bundle that renders nothing', async () => {
    const result = await run({
      pages: { '/': {}, '/ghost': { text: '404' } },
      bundles: { [`${ORIGIN}/app.js`]: 'r=[{path:"/ghost"}]' }
    });

    expect(result.docs.map((doc) => doc.route)).toEqual(['/']);
    expect(result.unreachable[0].url).toBe(`${ORIGIN}/ghost`);
  });

  it('keeps a bundle route that renders content', async () => {
    const result = await run({ pages: { '/': {}, '/real': {} }, bundles: { [`${ORIGIN}/app.js`]: 'r=[{path:"/real"}]' } });

    expect(result.docs.map((doc) => doc.route)).toEqual(['/', '/real']);
  });

  it('reports a route that leaves the site', async () => {
    const result = await run({ pages: { '/': { links: [`${ORIGIN}/out`] }, '/out': { finalUrl: 'https://elsewhere.com/' } } });

    expect(result.unreachable).toEqual([{ url: `${ORIGIN}/out`, why: 'redirects off-origin to https://elsewhere.com/' }]);
  });

  it('stops at the limit and reports what it left', async () => {
    const result = await run({ pages: { '/': { links: [`${ORIGIN}/a`, `${ORIGIN}/b`] }, '/a': {}, '/b': {} } }, 2);

    expect(result.docs).toHaveLength(2);
    expect(result.unreachable).toEqual([{ url: `${ORIGIN}/b`, why: 'hard limit reached' }]);
  });

  it('keeps the rendered page for a script-drawn shell and the served one otherwise', async () => {
    const shell = '<html><body><div id="root"></div></body></html>';
    const result = await run({ pages: { '/': { served: shell, rendered: html('<p>drawn</p>') }, '/a': { served: html('<p>served</p>'), rendered: html('<p>other</p>') } }, bundles: {} }, 5);
    const withLink = await run({ pages: { '/': { served: shell, rendered: html('<p>drawn</p>'), links: [`${ORIGIN}/a`] }, '/a': { served: html('<p>served</p>'), rendered: html('<p>other</p>') } } });

    expect(result.docs[0].html).toBe(html('<p>drawn</p>'));
    expect(withLink.docs.find((doc) => doc.route === '/a')?.html).toBe(html('<p>served</p>'));
  });
});
