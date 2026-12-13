import { describe, expect, it } from 'vitest';
import vercel from '../../../vercel.json';
import { SITEMAPS, sitemapIndexXml, sitemapXml } from './sitemap';
import { SITE_PATHS } from './paths';
import { SITE_URL } from './links';
import { redirect } from './redirect-rules';
import { PREVIEW_DIR } from './templates/paths';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_URLS_PER_SITEMAP = 50000;

const locs = (xml: string): string[] => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const allLocs = (): string[] => SITEMAPS.flatMap((s) => locs(sitemapXml(s.name)));
const lastmods = (xml: string): string[] => [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);

describe('sitemap files', () => {
  it('split the site by kind, so Search Console reports each kind apart', () => {
    expect(SITEMAPS.map((s) => s.name)).toEqual(['pages', 'plugins', 'tools', 'alternatives', 'templates', 'integrations']);
  });

  it('together list every site path once and no other', () => {
    expect([...allLocs()].sort()).toEqual(SITE_PATHS.map((p) => `${SITE_URL}${p}`).sort());
  });

  it('stay under the limit of one file', () => {
    for (const s of SITEMAPS) {
      expect(s.paths.length).toBeLessThanOrEqual(MAX_URLS_PER_SITEMAP);
      expect(s.paths.length).toBeGreaterThan(0);
    }
  });

  it('are all named by the index, which names nothing else', () => {
    expect(locs(sitemapIndexXml())).toEqual(SITEMAPS.map((s) => `${SITE_URL}/sitemap-${s.name}.xml`));
  });
});

describe('sitemap urls', () => {
  it('are the canonical form: https, www, no trailing slash, no query, no fragment', () => {
    for (const url of allLocs()) {
      expect(url).toMatch(/^https:\/\/www\.feega\.app(\/|(\/[a-z0-9.-]+)+)$/);
    }
  });

  it('are unique', () => {
    expect(new Set(allLocs()).size).toBe(allLocs().length);
  });

  it('are not a redirect source', () => {
    expect(SITE_PATHS.filter((p) => redirect(p))).toEqual([]);
  });

  it('are not a noindex preview frame', () => {
    expect(SITE_PATHS.filter((p) => p.startsWith(PREVIEW_DIR))).toEqual([]);
  });
});

describe('sitemap dates', () => {
  it('are plain days, and never later than today', () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const s of SITEMAPS) {
      for (const day of lastmods(sitemapXml(s.name))) {
        expect(day).toMatch(DAY);
        expect(day <= today).toBe(true);
      }
    }
  });

  it('dates the articles with the day they were checked', () => {
    expect(sitemapXml('alternatives')).toMatch(/\/alternatives\/[^<]+<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  });

  it('leaves a page undated when nothing says when it changed', () => {
    expect(sitemapXml('pages')).toContain(`<url><loc>${SITE_URL}/pricing</loc></url>`);
    expect(sitemapXml('plugins')).not.toContain('<lastmod>');
  });

  it('dates a file by its newest page', () => {
    const newest = lastmods(sitemapXml('alternatives')).sort().at(-1);
    expect(sitemapIndexXml()).toContain(`/sitemap-alternatives.xml</loc><lastmod>${newest}</lastmod>`);
  });
});

describe('host redirect', () => {
  it('sends the bare domain to www, permanently, with the path kept', () => {
    const rule = (vercel.redirects as { source: string; destination: string; statusCode: number; has?: { type: string; value: string }[] }[]).find(
      (r) => r.source === '/:path*' && r.has?.some((h) => h.type === 'host' && h.value === 'feega.app')
    );
    expect(rule?.destination).toBe(`${SITE_URL}/:path*`);
    expect(rule?.statusCode).toBe(301);
  });

  it('sends the bare domain home page to www too, since /:path* does not match the root on Vercel', () => {
    const root = (vercel.redirects as { source: string; destination: string; statusCode: number; has?: { type: string; value: string }[] }[]).find(
      (r) => r.source === '/' && r.has?.some((h) => h.type === 'host' && h.value === 'feega.app')
    );
    expect(root?.destination).toBe(`${SITE_URL}/`);
    expect(root?.statusCode).toBe(301);
  });
});
