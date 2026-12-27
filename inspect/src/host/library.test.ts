import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCatalog, type Catalog, type CatalogItem } from '../../../packages/library/src/catalog';
import { Collection } from '../../../packages/library/src/collections';
import { catalogFile, entriesOf, insertAskOf } from './library';

const makeItem = (id: string, tier: 'free' | 'pro', extra: Partial<CatalogItem> = {}): CatalogItem => ({
  id,
  name: id.replace('-', ' '),
  description: 'desc',
  category: 'section',
  tags: ['tag'],
  frameworks: ['html', 'svelte', 'react', 'vue', 'astro'],
  dependencies: [],
  fonts: [],
  tier,
  collection: Collection.Feega,
  component: 'Comp',
  files: { svelte: [{ name: 'Comp.svelte', text: '<div />' }], react: [], vue: [], astro: [] },
  page: `<!doctype html><html><body>${id}</body></html>`,
  parts: [],
  ...extra
});

const SAMPLE: Catalog = {
  tokens: ':root { --x: 1; }\n',
  items: [
    makeItem('hero-split', 'free'),
    makeItem('pricing-pro', 'pro'),
    makeItem('landing', 'free', { category: 'page', parts: ['hero-split', 'pricing-pro'] })
  ]
};

describe('entriesOf', () => {
  it('strips pro page payloads, keeps free pages, resolves part names and omits files', () => {
    const entries = entriesOf(SAMPLE);

    expect(entries).toHaveLength(3);
    expect(entries[0].page).toContain('hero-split');
    expect(entries[1].page).toBe('');
    expect(entries[2].parts).toEqual(['hero split', 'pricing pro']);
    expect('files' in entries[0]).toBe(false);
  });
});

describe('insertAskOf', () => {
  it('returns files for free items and empty files for pro items', () => {
    const free = insertAskOf(SAMPLE, 'hero-split');
    const pro = insertAskOf(SAMPLE, 'pricing-pro');

    expect(free.ok && free.item.files.svelte).toHaveLength(1);
    expect(pro.ok && pro.pro).toBe(true);
    expect(pro.ok && pro.item.files.svelte).toEqual([]);
  });

  it('refuses a missing catalog or unknown id', () => {
    expect(insertAskOf(null, 'hero-split').ok).toBe(false);
    expect(insertAskOf(SAMPLE, 'nope').ok).toBe(false);
  });
});

describe('catalogFile', () => {
  it('strips pro pages on load, caches within ttl and evicts after ttl', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'catalog-file-'));
    const file = join(dir, 'library.json');
    writeFileSync(file, JSON.stringify(SAMPLE));

    const load = catalogFile(file, 40);
    const first = await load();
    expect(first?.items[0].page).toContain('hero-split');
    expect(first?.items[1].page).toBe('');

    const updated: Catalog = { ...SAMPLE, tokens: ':root { --x: 2; }\n' };
    writeFileSync(file, JSON.stringify(updated));

    const cached = await load();
    expect(cached?.tokens).toBe(SAMPLE.tokens);

    await new Promise((resolve) => setTimeout(resolve, 70));

    const reloaded = await load();
    expect(reloaded?.tokens).toBe(updated.tokens);
  });

  it('returns null when the file does not exist', async () => {
    const load = catalogFile(join(tmpdir(), 'missing-library-catalog.json'));

    expect(await load()).toBeNull();
  });
});

describe('buildCatalog', () => {
  it('emits empty page for pro items and pro pages while keeping free pages', () => {
    const catalog = buildCatalog();
    const proItems = catalog.items.filter((item) => item.tier === 'pro');
    const freeItems = catalog.items.filter((item) => item.tier === 'free');

    expect(proItems.length).toBeGreaterThan(0);
    expect(proItems.every((item) => item.page === '')).toBe(true);
    expect(freeItems.length).toBeGreaterThan(0);
    expect(freeItems.every((item) => item.page.length > 0)).toBe(true);
  });
});
