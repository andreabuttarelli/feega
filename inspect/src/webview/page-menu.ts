import { pageTitle } from './page-title';
import type { Entry } from './tab-bar';

export type MenuPage = { entry: Entry; name: string; group: string | null };

export type MenuRow = { id: string; page: MenuPage } | { id: string; group: string; own: MenuPage | null; pages: MenuPage[] };

const ROOT = '/';
const DEEPER = ' / ';

const partsOf = (path: string) => path.split(ROOT).filter(Boolean);

const wordsOf = (parts: string[]) => (parts.length === 0 ? [ROOT] : parts.map((part) => `/${part}`)).map((part) => pageTitle(part).toLowerCase()).join(DEEPER);

const pageOf = (entry: Entry, parts: string[], group: string | null): MenuPage => ({ entry, name: entry.title ?? wordsOf(parts), group });

export function pageMenu(entries: Entry[]): MenuRow[] {
  const bySegment = new Map<string, Entry[]>();
  for (const entry of entries) {
    const segment = partsOf(entry.key)[0] ?? '';
    bySegment.set(segment, [...(bySegment.get(segment) ?? []), entry]);
  }

  return [...bySegment]
    .sort(([a], [b]) => Number(a !== '') - Number(b !== ''))
    .map(([segment, members]) => {
      const id = `${ROOT}${segment}`;
      if (members.length === 1) {
        return { id, page: pageOf(members[0], partsOf(members[0].key), null) };
      }

      const group = wordsOf([segment]);
      const index = members.find((entry) => entry.key === id);
      const pages = members.filter((entry) => entry !== index).map((entry) => pageOf(entry, partsOf(entry.key).slice(1), group));

      return { id, group, own: index ? pageOf(index, [segment], null) : null, pages };
    });
}

export function pageMatches(rows: MenuRow[], query: string): MenuPage[] {
  const needle = query.trim().toLowerCase();
  const all = rows.flatMap((row) => ('page' in row ? [row.page] : [...(row.own ? [row.own] : []), ...row.pages]));

  return all.filter((one) => `${one.name} ${one.entry.label} ${one.entry.key}`.toLowerCase().includes(needle));
}
