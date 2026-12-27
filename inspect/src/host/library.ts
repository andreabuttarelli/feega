import { readFile } from 'node:fs/promises';
import type { InsertItem } from '@feega/live-edit/library-insert';
import type { Catalog, CatalogItem } from '../../../packages/library/src/catalog';
import type { LibraryEntry } from '../messages';

export const INCLUDED_IN_CLOUD = 'Included in Feega Cloud';

const PRO_TIER = 'pro';
const CACHE_TTL_MS = 30_000;
const NO_FILES: InsertItem['files'] = { svelte: [], react: [], vue: [], astro: [] };

export type InsertAsk = { ok: true; item: InsertItem; tokens: string; pro: boolean; category: string } | { ok: false; reason: string };

const trimItem = (item: CatalogItem): CatalogItem =>
  item.tier === PRO_TIER && item.page ? { ...item, page: '' } : item;

const trimCatalog = (catalog: Catalog): Catalog => ({
  tokens: catalog.tokens,
  items: catalog.items.map(trimItem)
});

export function entriesOf(catalog: Catalog): LibraryEntry[] {
  const names = new Map(catalog.items.map((item) => [item.id, item.name]));

  return catalog.items.map(({ id, name, description, category, tags, tier, collection, page, parts }) => ({
    id,
    name,
    description,
    category,
    tags,
    tier,
    collection,
    page: tier === PRO_TIER ? '' : page,
    parts: parts.map((part) => names.get(part) ?? part)
  }));
}

export function insertAskOf(catalog: Catalog | null, id: string): InsertAsk {
  if (!catalog) {
    return { ok: false, reason: 'the library is not available' };
  }

  const found = catalog.items.find((item) => item.id === id);
  if (!found) {
    return { ok: false, reason: `no library item ${id}` };
  }

  const pro = found.tier === PRO_TIER;
  const files = pro ? NO_FILES : found.files;
  return { ok: true, item: { id: found.id, component: found.component, fonts: found.fonts, files }, tokens: catalog.tokens, pro, category: found.category };
}

export function catalogFile(path: string, ttlMs = CACHE_TTL_MS): () => Promise<Catalog | null> {
  let loaded: Promise<Catalog | null> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    loaded = null;
  };

  const scheduleEvict = () => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(clear, ttlMs);
    timer.unref?.();
  };

  return () => {
    if (!loaded) {
      loaded = readFile(path, 'utf8').then(
        (text) => trimCatalog(JSON.parse(text) as Catalog),
        () => {
          clear();
          return null;
        }
      );
    }
    scheduleEvict();
    return loaded;
  };
}
