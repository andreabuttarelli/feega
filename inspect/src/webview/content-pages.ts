import type { PageRow } from './pages';
import { pageTitle, withLocaleOf, withoutLocale } from './page-title';

export type PageEntry = { route: string; title: string; current: boolean; open: string | null };

type Listed = Pick<PageRow, 'route' | 'dynamic' | 'current'> & { examples: { path: string }[] };

const PAGE_PATH = /^\/[^#?.]*(\.html)?$/;

const PARAMETER = /\[/;

function localizedEntries(rows: Listed[], linked: string[], here: string, locales: string[]): PageEntry[] {
  const bare = (route: string) => withoutLocale(route, locales);
  const current = bare(here);
  const fromRows = rows.map((r) => ({ route: bare(r.route), open: PARAMETER.test(bare(r.route)) ? (r.examples[0]?.path ?? null) : null }));
  const fromLinks = [...new Set(linked)].filter((path) => PAGE_PATH.test(path)).map((path) => ({ route: bare(path), open: null }));
  const unique = [...fromRows, ...fromLinks].filter((entry, index, all) => all.findIndex((other) => other.route === entry.route) === index);

  return unique.map(({ route, open }) => ({ route, title: pageTitle(route), current: route === current, open: PARAMETER.test(route) ? open : withLocaleOf(route, here, locales) }));
}

export function pageEntries(rows: Listed[], linked: string[], here: string, locales: string[] = []): PageEntry[] {
  if (locales.length) {
    return localizedEntries(rows, linked, here, locales);
  }
  const known = new Set(rows.map((r) => r.route));
  const extra = [...new Set(linked)].filter((path) => PAGE_PATH.test(path) && !known.has(path));
  const listed = rows.map((r) => ({ route: r.route, title: pageTitle(r.route), current: r.current, open: r.dynamic ? (r.examples[0]?.path ?? null) : r.route }));

  return [...listed, ...extra.map((route) => ({ route, title: pageTitle(route), current: route === here, open: route }))];
}
