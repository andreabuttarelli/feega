import type { VariantRow, VariantsView } from '../host/page-variants';

const FIRST_LETTER = 65;
const LETTERS = 26;

export const BASE_LABEL = 'Base';

export function nextName(rows: VariantRow[]): string {
  const taken = new Set(rows.map((r) => r.name));
  for (let n = rows.length; ; n++) {
    const name = `Variant ${String.fromCharCode(FIRST_LETTER + (n % LETTERS))}${n >= LETTERS ? Math.floor(n / LETTERS) : ''}`;
    if (!taken.has(name)) {
      return name;
    }
  }
}

const HOME_BASE = '/home';
const NOT_SLUG = /[^a-z0-9]+/g;
const EDGE_DASH = /^-+|-+$/g;

export function pageRouteOf(route: string, name: string): string {
  const slug = name.toLowerCase().replace(NOT_SLUG, '-').replace(EDGE_DASH, '');

  return `${route === '/' ? HOME_BASE : route}-${slug}`;
}

export const activeRow = (view: VariantsView | null): VariantRow | null => view?.rows.find((r) => r.id === view.active) ?? null;

export const labelOf = (view: VariantsView | null): string => activeRow(view)?.name ?? BASE_LABEL;

const FIRST_STATIC = /^\/([^/[]+)(\/|$)/;

export function dynamicPageRouteOf(pattern: string, name: string): string {
  const slug = name.toLowerCase().replace(NOT_SLUG, '-').replace(EDGE_DASH, '');
  const first = FIRST_STATIC.exec(pattern);
  if (!first) {
    return `/${slug}${pattern}`;
  }

  return `/${first[1]}-${slug}${pattern.slice(first[0].length - first[2].length)}`;
}
