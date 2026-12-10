import { describe, expect, it } from 'vitest';
import { routesOf, sitemapRoutes } from './routes';

describe('routesOf', () => {
  it('finds SvelteKit pages and skips dynamic ones', () => {
    const paths = ['src/routes/+page.svelte', 'src/routes/pricing/+page.svelte', 'src/routes/blog/[slug]/+page.svelte', 'src/routes/(shop)/cart/+page.svelte', 'src/routes/api/x/+server.ts'];

    expect(routesOf(paths)).toEqual(['/', '/cart', '/pricing']);
  });

  it('finds Next app and pages routers', () => {
    const paths = ['app/page.tsx', 'app/about/page.tsx', 'src/app/(m)/team/page.jsx', 'pages/index.tsx', 'pages/contact.tsx', 'pages/_app.tsx', 'pages/api/hi.ts', 'pages/p/[id].tsx'];

    expect(routesOf(paths)).toEqual(['/', '/about', '/contact', '/team']);
  });

  it('finds Astro and plain html pages', () => {
    const paths = ['src/pages/index.astro', 'src/pages/docs/intro.md', 'index.html', 'about/index.html', 'contact.html', 'src/components/Hero.astro'];

    expect(routesOf(paths)).toEqual(['/', '/about', '/contact.html', '/docs/intro']);
  });
});

describe('sitemapRoutes', () => {
  it('keeps same-origin paths only', () => {
    const xml = '<urlset><url><loc>https://cliente.com/</loc></url><url><loc>https://cliente.com/team/</loc></url><url><loc>https://evil.com/x</loc></url><url><loc>https://cliente.com/a?b=1#c</loc></url></urlset>';

    expect(sitemapRoutes(xml, 'https://cliente.com')).toEqual(['/', '/team', '/a']);
  });
});

describe('locale segment routes', () => {
  it('lists pages under a [locale], [lang] or [[lang]] folder without the segment', () => {
    expect(routesOf(['app/[locale]/page.tsx', 'app/[locale]/about/page.tsx', 'src/routes/[[lang]]/pricing/+page.svelte', 'src/pages/[lang]/index.astro'])).toEqual(['/', '/about', '/pricing']);
  });

  it('still skips other dynamic segments', () => {
    expect(routesOf(['app/[locale]/blog/[slug]/page.tsx'])).toEqual([]);
  });
});
