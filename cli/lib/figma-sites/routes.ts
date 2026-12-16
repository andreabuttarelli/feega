export enum Via {
  Start = 'start',
  Sitemap = 'sitemap',
  Link = 'link',
  Menu = 'menu',
  Bundle = 'bundle'
}

export type Found = { url: string; via: Via };

const NOT_A_PAGE = /\.(pdf|zip|png|jpe?g|gif|svg|webp|mp4|xml|txt|ico|css|js)$/i;
const SITEMAP_LOC = /<loc>([^<]+)<\/loc>/g;
const BUNDLE_ROUTE = /(?:path|to|href):\s*"(\/[a-z0-9\-_/]*)"/gi;
const DYNAMIC_SEGMENT = /[:*]/;

export const sitemapLinks = (xml: string): string[] => [...xml.matchAll(SITEMAP_LOC)].map((match) => match[1]);

export const bundleRoutes = (js: string): string[] => [...js.matchAll(BUNDLE_ROUTE)].map((match) => match[1]).filter((route) => !DYNAMIC_SEGMENT.test(route));

export class Routes {
  private readonly foundBy = new Map<string, Via>();
  private readonly queue: string[] = [];

  constructor(private readonly origin: string) {}

  discover(link: string, via: Via): void {
    const url = this.normalize(link);
    if (!url || this.foundBy.has(url)) {
      return;
    }

    this.foundBy.set(url, via);
    this.queue.push(url);
  }

  next(): string | undefined {
    return this.queue.shift();
  }

  pending(): string[] {
    return [...this.queue];
  }

  found(): Found[] {
    return [...this.foundBy].map(([url, via]) => ({ url, via }));
  }

  viaOf(url: string): Via | undefined {
    return this.foundBy.get(url);
  }

  private normalize(link: string): string | null {
    try {
      const url = new URL(link, this.origin);
      if (url.origin !== this.origin || NOT_A_PAGE.test(url.pathname)) {
        return null;
      }

      return url.origin + (url.pathname.replace(/\/+$/, '') || '/');
    } catch {
      return null;
    }
  }
}
