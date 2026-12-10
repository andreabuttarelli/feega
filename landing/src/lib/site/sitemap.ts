import { SITE_URL } from './links';
import { SITE_GROUPS } from './paths';
import { HUBS } from './topics';
import { topicPath } from './topics/topic';
import { ALTERNATIVES, ALTERNATIVES_PATH, alternativePath } from './alternatives';

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8"?>';
const NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';

export const SITEMAPS = SITE_GROUPS;

export const sitemapPath = (name: string) => `/sitemap-${name}.xml`;

const latest = (dates: readonly string[]): string => [...dates].sort().at(-1) ?? '';

function lastModified(): ReadonlyMap<string, string> {
  const dates = new Map<string, string>();
  const articles = Object.entries(ALTERNATIVES);

  for (const [slug, article] of articles) {
    dates.set(alternativePath(slug), article.checked);
  }
  dates.set(ALTERNATIVES_PATH, latest(articles.map(([, a]) => a.checked)));

  for (const hub of HUBS) {
    const topics = Object.entries(hub.topics);
    for (const [slug, topic] of topics) {
      dates.set(topicPath(hub, slug), topic.checked);
    }
    dates.set(hub.path, latest(topics.map(([, t]) => t.checked)));
  }

  return dates;
}

const stamp = (day: string) => (day ? `<lastmod>${day}</lastmod>` : '');

const document = (root: string, entries: readonly string[]) => [XML_HEADER, `<${root} xmlns="${NAMESPACE}">`, ...entries, `</${root}>`, ''].join('\n');

export function sitemapXml(name: string): string {
  const dates = lastModified();
  const paths = SITEMAPS.find((s) => s.name === name)?.paths ?? [];

  return document(
    'urlset',
    paths.map((path) => `  <url><loc>${SITE_URL}${path}</loc>${stamp(dates.get(path) ?? '')}</url>`)
  );
}

export function sitemapIndexXml(): string {
  const dates = lastModified();

  return document(
    'sitemapindex',
    SITEMAPS.map((s) => `  <sitemap><loc>${SITE_URL}${sitemapPath(s.name)}</loc>${stamp(latest(s.paths.flatMap((p) => dates.get(p) ?? [])))}</sitemap>`)
  );
}

export const allSitemapsXml = (): string => SITEMAPS.map((s) => sitemapXml(s.name)).join('');
