import { describe, expect, it } from 'vitest';
import { Routes, Via, bundleRoutes, sitemapLinks } from './routes';

const ORIGIN = 'https://site.figma.site';

describe('Routes', () => {
  it('normalizes trailing slashes and ignores other hosts, files and duplicates', () => {
    const routes = new Routes(ORIGIN);

    routes.discover(`${ORIGIN}/about/`, Via.Link);
    routes.discover(`${ORIGIN}/about`, Via.Menu);
    routes.discover('https://other.com/x', Via.Link);
    routes.discover(`${ORIGIN}/cv.pdf`, Via.Link);
    routes.discover('/contact#form', Via.Link);

    expect(routes.found()).toEqual([
      { url: `${ORIGIN}/about`, via: Via.Link },
      { url: `${ORIGIN}/contact`, via: Via.Link }
    ]);
  });

  it('hands out each route once, in the order found', () => {
    const routes = new Routes(ORIGIN);
    routes.discover(ORIGIN, Via.Start);
    routes.discover('/b', Via.Sitemap);

    expect([routes.next(), routes.next(), routes.next()]).toEqual([`${ORIGIN}/`, `${ORIGIN}/b`, undefined]);
  });

  it('returns what it never visited', () => {
    const routes = new Routes(ORIGIN);
    routes.discover('/a', Via.Link);
    routes.discover('/b', Via.Link);
    routes.next();

    expect(routes.pending()).toEqual([`${ORIGIN}/b`]);
  });

  it('says how a route was found', () => {
    const routes = new Routes(ORIGIN);
    routes.discover('/a', Via.Bundle);

    expect(routes.viaOf(`${ORIGIN}/a`)).toBe(Via.Bundle);
  });
});

describe('route sources', () => {
  it('reads locations out of a sitemap', () => {
    expect(sitemapLinks('<urlset><url><loc>https://a/x</loc></url><url><loc>https://a/y</loc></url></urlset>')).toEqual(['https://a/x', 'https://a/y']);
  });

  it('reads static route strings out of a bundle and skips params and wildcards', () => {
    const js = 'routes=[{path:"/",x:1},{path:"/projects/one"},{path:"/p/:id"},{to:"/about"},{path:"*"},{href:"/a-b_c"}]';

    expect(bundleRoutes(js)).toEqual(['/', '/projects/one', '/about', '/a-b_c']);
  });
});
