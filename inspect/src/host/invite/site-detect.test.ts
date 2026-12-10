import { describe, expect, it } from 'vitest';
import { memoryFiles } from './memory-files';
import { detectSite, detectSites } from './site-detect';

const siteOf = (map: Record<string, string>) => detectSite(memoryFiles(map));

describe('detectSite', () => {
  it('reads package.json homepage', async () => {
    expect(await siteOf({ 'package.json': '{"homepage":"https://acme.com/blog"}' })).toBe('https://acme.com');
  });

  it('reads the Astro site option', async () => {
    expect(await siteOf({ 'astro.config.mjs': "export default defineConfig({ site: 'https://astro.example.org', })" })).toBe('https://astro.example.org');
  });

  it('reads the Netlify production URL', async () => {
    expect(await siteOf({ 'netlify.toml': '[context.production.environment]\n  URL = "https://nl.example.com"' })).toBe('https://nl.example.com');
  });

  it('reads a Wrangler route pattern', async () => {
    expect(await siteOf({ 'wrangler.toml': 'name = "w"\nroute = "cf.example.com/*"' })).toBe('https://cf.example.com');
    expect(await siteOf({ 'wrangler.jsonc': '{ "routes": [{ "pattern": "cfj.example.com/*", "zone_name": "example.com" }] }' })).toBe('https://cfj.example.com');
  });

  it('reads the first Vercel alias', async () => {
    expect(await siteOf({ 'vercel.json': '{"alias":["vc.example.com","other.example.com"]}' })).toBe('https://vc.example.com');
  });

  it('derives the vercel.app address from the linked project', async () => {
    expect(await siteOf({ '.vercel/project.json': '{"projectId":"p","projectName":"my-site"}' })).toBe('https://my-site.vercel.app');
  });

  it('reads a Next config site URL', async () => {
    expect(await siteOf({ 'next.config.mjs': "export default { env: { SITE_URL: 'https://next.example.com' } }" })).toBe('https://next.example.com');
  });

  it('reads a CNAME file', async () => {
    expect(await siteOf({ CNAME: 'pages.example.com\n' })).toBe('https://pages.example.com');
  });

  it('prefers the earlier detector', async () => {
    expect(await siteOf({ 'package.json': '{"homepage":"https://second.com"}', 'astro.config.mjs': "site: 'https://first.com'" })).toBe('https://first.com');
  });

  it('skips a detector that finds nothing and returns null when none do', async () => {
    expect(await siteOf({ 'package.json': '{"name":"x"}', 'astro.config.mjs': 'export default {}' })).toBeNull();
    expect(await siteOf({})).toBeNull();
  });

  it('ignores a malformed package.json', async () => {
    expect(await siteOf({ 'package.json': '{oops', 'CNAME': 'a.example.com' })).toBe('https://a.example.com');
  });
});

const sitesOf = (map: Record<string, string>) => detectSites(memoryFiles(map));
const only = async (map: Record<string, string>) => (await sitesOf(map))[0];

describe('detectSites sources', () => {
  it('reads a page canonical link through the SEO readers', async () => {
    const page = '<html><head><link rel="canonical" href="https://canon.com/"></head><body></body></html>';

    expect(await only({ 'index.html': page })).toEqual({ origin: 'https://canon.com', source: 'canonical link' });
  });

  it('reads the Next alternates canonical', async () => {
    const layout = "export const metadata = { alternates: { canonical: 'https://nextcanon.com/' } }; export default function L() { return null }";

    expect(await only({ 'package.json': '{"dependencies":{"next":"1"}}', 'app/page.tsx': 'export default function P() { return null }', 'app/layout.tsx': layout })).toEqual({ origin: 'https://nextcanon.com', source: 'canonical link' });
  });

  it('reads the Next metadataBase', async () => {
    const layout = "export const metadata = { metadataBase: new URL('https://base.com') }";

    expect(await only({ 'app/layout.tsx': layout })).toEqual({ origin: 'https://base.com', source: 'metadataBase' });
  });

  it('reads og:url in any attribute order', async () => {
    expect(await only({ 'index.html': '<meta content="https://og.com/x" property="og:url">' })).toEqual({ origin: 'https://og.com', source: 'og:url' });
    expect(await only({ 'src/routes/+layout.svelte': '<svelte:head><meta property="og:url" content="https://svog.com" /></svelte:head>' })).toEqual({ origin: 'https://svog.com', source: 'og:url' });
  });

  it('reads the Next openGraph url', async () => {
    expect(await only({ 'app/layout.tsx': "export const metadata = { openGraph: { title: 'a', url: 'https://ogn.com' } }" })).toEqual({ origin: 'https://ogn.com', source: 'og:url' });
  });

  it('reads the Astro site with its file name', async () => {
    expect(await only({ 'astro.config.ts': "export default { site: 'https://astro.com' }" })).toEqual({ origin: 'https://astro.com', source: 'astro.config.ts' });
  });

  it('reads the SvelteKit prerender origin and absolute assets path', async () => {
    expect(await only({ 'svelte.config.js': "export default { kit: { prerender: { origin: 'https://kit.com' } } }" })).toEqual({ origin: 'https://kit.com', source: 'svelte.config.js' });
    expect(await only({ 'svelte.config.js': "export default { kit: { paths: { assets: 'https://cdn.kit.com' } } }" })).toEqual({ origin: 'https://cdn.kit.com', source: 'svelte.config.js' });
  });

  it('reads the Nuxt site url', async () => {
    expect(await only({ 'nuxt.config.ts': "export default defineNuxtConfig({ site: { url: 'https://nuxt.com', name: 'x' } })" })).toEqual({ origin: 'https://nuxt.com', source: 'nuxt.config.ts' });
  });

  it('reads next-sitemap siteUrl', async () => {
    expect(await only({ 'next-sitemap.config.js': "module.exports = { siteUrl: 'https://map.com', generateRobotsTxt: true }" })).toEqual({ origin: 'https://map.com', source: 'next-sitemap.config.js' });
  });

  it('reads the first sitemap loc and the robots Sitemap line', async () => {
    expect(await only({ 'public/sitemap.xml': '<urlset><url><loc>https://sm.com/a</loc></url></urlset>' })).toEqual({ origin: 'https://sm.com', source: 'public/sitemap.xml' });
    expect(await only({ 'public/robots.txt': 'User-agent: *\nSitemap: https://rb.com/sitemap.xml\n' })).toEqual({ origin: 'https://rb.com', source: 'public/robots.txt' });
  });

  it('reads only the public site url names from env files', async () => {
    expect(await only({ '.env.production': 'NEXT_PUBLIC_SITE_URL=https://env.com\nSECRET=https://leak.com' })).toEqual({ origin: 'https://env.com', source: '.env.production' });
    expect(await only({ '.env': 'PUBLIC_SITE_URL="https://p.com"' })).toMatchObject({ origin: 'https://p.com' });
    expect(await only({ '.env': 'SITE_URL=https://s.com' })).toMatchObject({ origin: 'https://s.com' });
    expect(await only({ '.env': 'VITE_SITE_URL=https://v.com' })).toMatchObject({ origin: 'https://v.com' });
    expect(await sitesOf({ '.env': 'DATABASE_URL=https://db.com\nAPI_URL=https://api.com' })).toEqual([]);
  });

  it('reads CNAME, package homepage, vercel and netlify files with their names', async () => {
    expect(await only({ CNAME: 'pages.com' })).toEqual({ origin: 'https://pages.com', source: 'CNAME' });
    expect(await only({ 'package.json': '{"homepage":"https://home.com"}' })).toEqual({ origin: 'https://home.com', source: 'package.json' });
    expect(await only({ 'vercel.json': '{"alias":["vc.com"]}' })).toEqual({ origin: 'https://vc.com', source: 'vercel.json' });
    expect(await only({ 'netlify.toml': 'URL = "https://nl.com"' })).toEqual({ origin: 'https://nl.com', source: 'netlify.toml' });
  });

  it('guesses the host address from the git remote', async () => {
    const remote = '[remote "origin"]\n\turl = git@github.com:acme/my-site.git\n';

    expect(await only({ '.git/config': remote, 'vercel.json': '{}' })).toEqual({ origin: 'https://my-site.vercel.app', source: 'git remote' });
    expect(await only({ '.git/config': remote, 'netlify.toml': '[build]' })).toEqual({ origin: 'https://my-site.netlify.app', source: 'git remote' });
    expect(await only({ '.git/config': '[remote "origin"]\n\turl = https://github.com/acme/acme.github.io.git' })).toEqual({ origin: 'https://acme.github.io', source: 'git remote' });
    expect(await sitesOf({ '.git/config': remote })).toEqual([]);
  });

  it('ignores localhost and example.com', async () => {
    expect(await sitesOf({ 'astro.config.mjs': "site: 'http://localhost:4321'", 'package.json': '{"homepage":"https://example.com"}', 'CNAME': 'www.example.com' })).toEqual([]);
  });

  it('lists every distinct address in source order', async () => {
    const sites = await sitesOf({ 'astro.config.mjs': "site: 'https://a.com'", 'package.json': '{"homepage":"https://b.com"}', 'CNAME': 'a.com' });

    expect(sites).toEqual([
      { origin: 'https://a.com', source: 'astro.config.mjs' },
      { origin: 'https://b.com', source: 'package.json' }
    ]);
  });

  it('the first hit wins for detectSite', async () => {
    expect(await siteOf({ '.env': 'SITE_URL=https://env.com', 'package.json': '{"homepage":"https://home.com"}' })).toBe('https://env.com');
  });
});
