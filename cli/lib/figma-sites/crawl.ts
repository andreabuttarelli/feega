import { Screen, type Crawler, type Visited } from './ports';
import { Routes, Via, bundleRoutes, sitemapLinks, type Found } from './routes';

const SCRIPT_SHELL = /<div id="root">\s*<\/div>/;
const NOT_FOUND_TEXT = /^(404|page not found|not found)/i;
const JAVASCRIPT = /javascript/;
const HTTP_FAILED = 400;

export type Doc = { url: string; route: string; html: string };

export type Unreachable = { url: string; why: string };

export type Crawled = { origin: string; docs: Doc[]; found: Found[]; unreachable: Unreachable[] };

export type CrawlOptions = { startUrl: string; limit: number; pause: () => Promise<void>; say: (line: string) => void };

const drawnByScript = (page: Visited): boolean => SCRIPT_SHELL.test(page.served);

const emptyRoute = (page: Visited): boolean => !page.text || NOT_FOUND_TEXT.test(page.text);

const failureOf = (page: Visited, origin: string): string | null => {
  if (page.status >= HTTP_FAILED) {
    return `HTTP ${page.status}`;
  }
  if (new URL(page.finalUrl).origin !== origin) {
    return `redirects off-origin to ${page.finalUrl}`;
  }

  return null;
};

async function discoverFromSitemap(crawler: Crawler, routes: Routes, origin: string): Promise<void> {
  const sitemap = await crawler.get(`${origin}/sitemap.xml`);
  if (!sitemap) {
    return;
  }
  for (const link of sitemapLinks(sitemap.body.toString('utf8'))) {
    routes.discover(link, Via.Sitemap);
  }
}

function discoverFromBundles(crawler: Crawler, routes: Routes, origin: string): void {
  for (const [url, asset] of crawler.captured()) {
    if (!JAVASCRIPT.test(asset.contentType) || new URL(url).origin !== origin) {
      continue;
    }
    for (const route of bundleRoutes(asset.body.toString('utf8'))) {
      routes.discover(route, Via.Bundle);
    }
  }
}

export async function crawl(crawler: Crawler, { startUrl, limit, pause, say }: CrawlOptions): Promise<Crawled> {
  const origin = new URL(startUrl).origin;
  const routes = new Routes(origin);
  const docs: Doc[] = [];
  const unreachable: Unreachable[] = [];

  routes.discover(startUrl, Via.Start);
  await discoverFromSitemap(crawler, routes, origin);

  while (docs.length < limit) {
    const url = routes.next();
    if (!url) {
      break;
    }

    const visit = await crawler.visit(url, Screen.Desktop);
    if (!visit.ok) {
      unreachable.push({ url, why: visit.why });
      continue;
    }

    const page = visit.page;
    const failure = failureOf(page, origin);
    if (failure) {
      unreachable.push({ url, why: failure });
      continue;
    }
    if (routes.viaOf(url) === Via.Bundle && emptyRoute(page)) {
      unreachable.push({ url, why: 'bundle path renders empty/404 in the router' });
      continue;
    }

    docs.push({ url, route: new URL(url).pathname, html: drawnByScript(page) ? page.rendered : page.served });
    page.links.forEach((link) => routes.discover(link, Via.Link));
    (await crawler.menuLinks(url)).forEach((link) => routes.discover(link, Via.Menu));
    discoverFromBundles(crawler, routes, origin);
    say(`captured ${url} (${routes.pending().length} left)`);
    await pause();
  }

  routes.pending().forEach((url) => unreachable.push({ url, why: 'hard limit reached' }));

  return { origin, docs, found: routes.found(), unreachable };
}
