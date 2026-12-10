import { sameSite } from '../../../../packages/site-text/src/address';
import { seoOf, SeoKey } from '../../../../packages/site-text/src/seo';
import type { Source } from '../../../../packages/site-text/src/match';
import { parseEnv } from '../data/env-file';
import { repoOfRemote } from './project-facts';
import { exists, type Files } from './files';
import type { SiteGuess } from '../handoff-types';

type Hit = { value: string; source: string };

type Detector = (files: Files) => Promise<Hit | null>;

const HTTP = /^https?:\/\//;
const URL_VALUE = String.raw`['"\`](https?:\/\/[^'"\`\s]+)`;
const PLACEHOLDER_HOSTS = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|(www\.)?example\.(com|org|net))$/i;
const ENV_NAMES = ['NEXT_PUBLIC_SITE_URL', 'PUBLIC_SITE_URL', 'SITE_URL', 'VITE_SITE_URL'];
const ENV_FILES = ['.env.production', '.env', '.env.local'];
const SEO_SOURCES = [
  'package.json',
  ...['tsx', 'jsx', 'js', 'ts'].flatMap((ext) => [`app/layout.${ext}`, `src/app/layout.${ext}`, `app/page.${ext}`, `src/app/page.${ext}`, `pages/index.${ext}`, `src/pages/index.${ext}`, `pages/_app.${ext}`]),
  'src/routes/+layout.svelte',
  'src/routes/+page.svelte',
  'src/app.html',
  'src/pages/index.astro',
  'src/layouts/Layout.astro',
  'app.vue',
  'app/app.vue',
  'pages/index.vue',
  'app/pages/index.vue',
  'index.html',
  'public/index.html'
];
const SITEMAPS = ['public/sitemap.xml', 'static/sitemap.xml', 'sitemap.xml'];
const ROBOTS = ['public/robots.txt', 'static/robots.txt', 'robots.txt'];
const GITHUB_PAGES_SUFFIX = '.github.io';

const quoted = (pattern: RegExp) => (text: string): string | null => pattern.exec(text)?.[1] ?? null;

const afterKey = (key: string) => quoted(new RegExp(String.raw`\b${key}['"]?\s*[:=]\s*${URL_VALUE}`));

const homepage = (text: string): string | null => {
  try {
    const value = (JSON.parse(text) as { homepage?: unknown }).homepage;

    return typeof value === 'string' && HTTP.test(value) ? value : null;
  } catch {
    return null;
  }
};

const hostRoute = (text: string): string | null => {
  const host = /["']?(?:pattern|route)["']?\s*[:=]\s*["']([\w-]+(?:\.[\w-]+)+)(?:\/[^"']*)?["']/i.exec(text)?.[1];

  return host ? `https://${host}` : null;
};

const vercelProject = (text: string): string | null => {
  const name = /"projectName"\s*:\s*"([\w.-]+)"/.exec(text)?.[1];

  return name ? `https://${name}.vercel.app` : null;
};

const vercelAlias = (text: string): string | null => {
  const alias = /"alias"\s*:\s*\[\s*"([^"]+)"/.exec(text)?.[1];

  return alias ? `https://${alias}` : null;
};

const cname = (text: string): string | null => {
  const host = text.trim().split(/\s+/)[0];

  return host && /^[\w-]+(\.[\w-]+)+$/.test(host) ? `https://${host}` : null;
};

const envSite = (text: string): string | null => {
  const env = parseEnv(text);
  const name = ENV_NAMES.find((one) => HTTP.test(env[one] ?? ''));

  return name ? env[name] : null;
};

const sitemapLoc = quoted(/<loc>\s*(https?:\/\/[^<\s]+)\s*<\/loc>/i);

const robotsSitemap = quoted(/^\s*Sitemap:\s*(https?:\/\/\S+)/im);

const metadataBase = quoted(new RegExp(String.raw`metadataBase\s*:\s*new\s+URL\(\s*${URL_VALUE}`));

const openGraphUrl = quoted(new RegExp(String.raw`openGraph\s*:\s*\{[^}]*?\burl\s*:\s*${URL_VALUE}`));

const ogMeta = (text: string): string | null => {
  const tag = /<meta\b[^>]*\b(?:property|name)=["']og:url["'][^>]*>/i.exec(text)?.[0];

  return tag ? (/\bcontent=["']([^"']+)["']/i.exec(tag)?.[1] ?? null) : null;
};

const fromFile = (paths: string[], pick: (text: string) => string | null, source?: string): Detector => async (files) => {
  for (const path of paths) {
    const text = await files.read(path);
    const value = text === null ? null : pick(text);
    if (value) {
      return { value, source: source ?? path };
    }
  }

  return null;
};

const seoTexts = async (files: Files): Promise<Source[]> => {
  const read = await Promise.all(SEO_SOURCES.map(async (path) => ({ path, text: await files.read(path) })));

  return read.filter((one): one is Source => one.text !== null);
};

const canonicalLink: Detector = async (files) => {
  const value = seoOf(await seoTexts(files), '/')?.fields.find((field) => field.key === SeoKey.Canonical)?.value;

  return value ? { value, source: 'canonical link' } : null;
};

const inSeoFiles = (pick: (text: string) => string | null, source: string): Detector => async (files) => {
  for (const one of await seoTexts(files)) {
    const value = pick(one.text);
    if (value) {
      return { value, source };
    }
  }

  return null;
};

const configs = (name: string): string[] => ['mjs', 'ts', 'js', 'mts', 'cjs'].map((ext) => `${name}.${ext}`);

const gitRemote: Detector = async (files) => {
  const repo = repoOfRemote(/^\s*url\s*=\s*(.+)$/m.exec((await files.read('.git/config')) ?? '')?.[1] ?? '')?.split('/');
  if (!repo) {
    return null;
  }
  const [owner, name] = repo;
  const guess = async (): Promise<string | null> => {
    if (name === `${owner}${GITHUB_PAGES_SUFFIX}`) {
      return `https://${name}`;
    }
    if ((await exists(files, 'vercel.json')) || (await exists(files, '.vercel/project.json'))) {
      return `https://${name}.vercel.app`;
    }

    return (await exists(files, 'netlify.toml')) ? `https://${name}.netlify.app` : null;
  };
  const value = await guess();

  return value ? { value, source: 'git remote' } : null;
};

export const DETECTORS: Detector[] = [
  canonicalLink,
  inSeoFiles(metadataBase, 'metadataBase'),
  inSeoFiles((text) => ogMeta(text) ?? openGraphUrl(text), 'og:url'),
  fromFile(configs('astro.config'), afterKey('site')),
  fromFile(configs('svelte.config'), (text) => afterKey('origin')(text) ?? afterKey('assets')(text)),
  fromFile(configs('nuxt.config'), quoted(new RegExp(String.raw`\bsite\s*:\s*\{[^}]*?\burl\s*:\s*${URL_VALUE}`))),
  fromFile(configs('next-sitemap.config'), afterKey('siteUrl')),
  fromFile(SITEMAPS, sitemapLoc),
  fromFile(ROBOTS, robotsSitemap),
  fromFile(ENV_FILES, envSite),
  fromFile(['CNAME', 'public/CNAME'], cname),
  fromFile(['package.json'], homepage),
  fromFile(['vercel.json'], vercelAlias),
  fromFile(['netlify.toml'], quoted(/^\s*(?:URL|SITE_URL|NEXT_PUBLIC_SITE_URL)\s*=\s*"(https?:\/\/[^"]+)"/m)),
  fromFile(['wrangler.toml', 'wrangler.json', 'wrangler.jsonc'], hostRoute),
  fromFile(['.vercel/project.json'], vercelProject),
  fromFile(configs('next.config'), afterKey('(?:NEXT_PUBLIC_SITE_URL|SITE_URL|siteUrl|baseUrl)')),
  gitRemote
];

const originOf = (value: string): string | null => {
  try {
    const url = new URL(value);

    return PLACEHOLDER_HOSTS.test(url.hostname) || !HTTP.test(url.origin) ? null : url.origin;
  } catch {
    return null;
  }
};

export async function detectSites(files: Files): Promise<SiteGuess[]> {
  const found: SiteGuess[] = [];
  for (const detector of DETECTORS) {
    const hit = await detector(files).catch(() => null);
    const origin = hit ? originOf(hit.value) : null;
    if (hit && origin && !found.some((one) => sameSite(one.origin, origin))) {
      found.push({ origin, source: hit.source });
    }
  }

  return found;
}

export async function detectSite(files: Files): Promise<string | null> {
  return (await detectSites(files))[0]?.origin ?? null;
}
