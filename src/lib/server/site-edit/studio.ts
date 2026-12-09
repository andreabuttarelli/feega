import { fieldsOf, formFieldsOf, type Field } from '@feega/site-text/fields';
import { i18nOf, type I18n } from '@feega/site-text/i18n-fields';
import type { Source } from '@feega/site-text/match';
import { snapshotOf } from '@feega/site-text/service';
import { segmentsOf } from '@feega/site-text/segments';
import { isTextBearing } from '@feega/site-text/kinds';
import { seoOf, type Seo } from '@feega/site-text/seo/index';
import { githubRepoPort, underRoot, withinRoot, type SiteHub } from './repo-port';
import { fetchLive, Want, type Fetch, type HostPolicy } from './live-page';
import { mergedRoutes, routeOfPath, routesOf, sitemapRoutes } from '@feega/site-text/routes';
import type { Site } from './sites';

export enum Preview {
  Live = 'live',
  Unavailable = 'unavailable'
}

export type Pages = { ok: true; pages: string[] };

export type PageFields = { ok: true; route: string; preview: Preview; fields: Field[]; i18n: I18n | null; seo: Seo | null };

export async function pagesOf(hub: SiteHub, site: Site, policy: HostPolicy, send?: Fetch): Promise<Pages> {
  const head = await hub.headOf(site.repo, site.branch);
  const paths = (await hub.treeAt(site.repo, head)).map((entry) => entry.path).filter((path) => underRoot(site.root, path) && isTextBearing(path)).map((path) => withinRoot(site.root, path));
  const sitemap = await fetchSitemap(site.origin, policy, send);

  return { ok: true, pages: mergedRoutes(routesOf(paths), sitemap) };
}

async function fetchSitemap(origin: string, policy: HostPolicy, send?: Fetch): Promise<string[]> {
  const live = await fetchLive(origin, '/sitemap.xml', policy, send, Want.Xml);

  return live.ok ? sitemapRoutes(live.html, origin) : [];
}

const withForms = (fields: Field[], files: Source[]): Field[] => [...fields, ...formFieldsOf(files, fields.map((field) => field.text))];

export async function pageFields(hub: SiteHub, site: Site, route: string, texts: string[]): Promise<PageFields> {
  const { files } = await snapshotOf(githubRepoPort(hub, site));
  const seo = seoOf(files.filter((file) => underRoot(site.root, file.path)).map((file) => ({ path: withinRoot(site.root, file.path), text: file.text })), route);
  if (texts.length > 0) {
    return { ok: true, route, preview: Preview.Live, fields: withForms(fieldsOf(texts, files, { route }), files), i18n: i18nOf(files, route), seo };
  }
  const own = files.filter((file) => routeOfPath(withinRoot(site.root, file.path)) === route);
  const fallback = own.flatMap((file) => segmentsOf(file.path, file.text).map((segment) => segment.text));

  return { ok: true, route, preview: Preview.Unavailable, fields: withForms(fieldsOf(fallback, files, { route }), files), i18n: i18nOf(files, route), seo };
}
