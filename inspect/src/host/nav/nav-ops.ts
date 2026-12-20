import { parseNav, type Nav, type NavPin, type NavTarget, type PageGroup } from './nav-spec';

export type NavResult = { nav: Nav } | { problem: string };

const same = (a: NavTarget, b: NavTarget) => a.kind === b.kind && a.id === b.id;

function checked(candidate: Nav): NavResult {
  const { nav, ignored } = parseNav(JSON.stringify(candidate));

  return ignored.length > 0 ? { problem: ignored[0].reason } : { nav };
}

function placed<T>(items: T[], item: T, position: number | undefined): T[] {
  const at = position === undefined ? items.length : Math.max(0, Math.min(position, items.length));

  return [...items.slice(0, at), item, ...items.slice(at)];
}

export function pin(nav: Nav, entry: NavPin, position?: number): NavResult {
  const rest = nav.pins.filter((p) => !same(p.target, entry.target));

  return checked({ ...nav, pins: placed(rest, entry, position) });
}

export function unpin(nav: Nav, target: NavTarget): NavResult {
  if (!nav.pins.some((p) => same(p.target, target))) {
    return { problem: `${target.kind} "${target.id}" is not pinned` };
  }

  return checked({ ...nav, pins: nav.pins.filter((p) => !same(p.target, target)) });
}

export function movePin(nav: Nav, target: NavTarget, position: number): NavResult {
  const found = nav.pins.find((p) => same(p.target, target));

  return found ? pin(nav, found, position) : { problem: `${target.kind} "${target.id}" is not pinned` };
}

export const setViewOrder = (nav: Nav, ids: string[]): NavResult => checked({ ...nav, views: ids });

export const setPageOrder = (nav: Nav, routes: string[]): NavResult => checked({ ...nav, pages: { ...nav.pages, order: routes } });

export const groupPages = (nav: Nav, groups: PageGroup[]): NavResult => checked({ ...nav, pages: { ...nav.pages, groups } });

export function orderedBy<T>(items: T[], order: string[], keyOf: (item: T) => string): T[] {
  const rank = new Map(order.map((key, index) => [key, index]));
  const listed = items.filter((item) => rank.has(keyOf(item))).sort((a, b) => rank.get(keyOf(a))! - rank.get(keyOf(b))!);

  return [...listed, ...items.filter((item) => !rank.has(keyOf(item)))];
}

export const applied = <T>(nav: Nav, items: T[], keyOf: (item: T) => string): T[] => orderedBy(items, nav.views, keyOf);

export type PageSection<T> = { title: string | null; pages: T[] };

export function pageSections<T>(pages: T[], keyOf: (page: T) => string, { order, groups }: Nav['pages']): PageSection<T>[] {
  const grouped = new Set(groups.flatMap((g) => g.routes));
  const loose = orderedBy(pages.filter((p) => !grouped.has(keyOf(p))), order, keyOf);
  const named = groups.map((g) => ({ title: g.title, pages: orderedBy(pages.filter((p) => g.routes.includes(keyOf(p))), g.routes, keyOf) })).filter((s) => s.pages.length > 0);

  return [{ title: null, pages: loose }, ...named];
}
