import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pageFonts, pagePartsOf, pageTier } from './page-model';
import { FRAMEWORKS, ITEMS_DIR, PAGE_CATEGORY, TOKENS_FILE, componentName, itemFiles, loadItems, loadPages, type Category, type FontNeed, type Framework, type LibraryItem, type PageManifest } from './index';

export const CATALOG_FRAMEWORKS = ['svelte', 'react', 'vue', 'astro'] as const;

export type CatalogFramework = (typeof CATALOG_FRAMEWORKS)[number];

export type CatalogFile = { name: string; text: string };

export interface CatalogItem extends Omit<LibraryItem, 'category'> {
	category: Category | typeof PAGE_CATEGORY;
	component: string;
	files: Record<CatalogFramework, CatalogFile[]>;
	page: string;
	parts: string[];
}

export interface Catalog {
	tokens: string;
	items: CatalogItem[];
}

const PRO_TIER = 'pro';

const read = (path: string) => readFileSync(path, 'utf8');

const filesOf = (item: LibraryItem, framework: Framework, itemsDir: string): CatalogFile[] =>
	itemFiles(item, framework, itemsDir).map((path) => ({ name: basename(path), text: read(path) }));

const pageOf = (tokens: string, item: LibraryItem, itemsDir: string): string => {
	const dir = join(itemsDir, item.id, 'html');
	return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${tokens}\n${read(join(dir, 'style.css'))}\nbody{margin:0;background:var(--feega-bg)}</style></head><body>${read(join(dir, 'index.html'))}</body></html>`;
};

const noFiles = () => Object.fromEntries(CATALOG_FRAMEWORKS.map((framework) => [framework, []])) as unknown as CatalogItem['files'];

const STYLE = /<style>([\s\S]*?)<\/style>/;
const BODY = /<body>([\s\S]*?)<\/body>/;

const composedPreview = (parts: CatalogItem[]): string => {
	const styles = parts.map((part) => part.page.match(STYLE)?.[1] ?? '').join('\n');
	const bodies = parts.map((part) => part.page.match(BODY)?.[1] ?? '').join('');
	return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style></head><body>${bodies}</body></html>`;
};

export function composedPage(page: PageManifest, items: CatalogItem[]): CatalogItem {
	const parts = pagePartsOf(page, items);
	const tier = pageTier(parts) as CatalogItem['tier'];
	return {
		...page,
		category: PAGE_CATEGORY,
		frameworks: [...FRAMEWORKS],
		dependencies: [],
		fonts: pageFonts(parts) as FontNeed[],
		tier,
		component: componentName(page.id),
		files: noFiles(),
		page: tier === PRO_TIER ? '' : composedPreview(parts)
	};
}

export function buildCatalog(itemsDir: string = ITEMS_DIR, tokensFile: string = TOKENS_FILE, proDir: string = join(itemsDir, '..', 'pro'), pagesDir: string = join(itemsDir, '..', 'pages')): Catalog {
	const tokens = read(tokensFile);
	const free = loadItems(itemsDir).map((item) => ({
		...item,
		component: componentName(item.id),
		files: Object.fromEntries(CATALOG_FRAMEWORKS.map((framework) => [framework, filesOf(item, framework, itemsDir)])) as CatalogItem['files'],
		page: pageOf(tokens, item, itemsDir),
		parts: []
	}));
	const pro = loadItems(proDir).map((item) => ({ ...item, component: componentName(item.id), files: noFiles(), page: '', parts: [] }));
	const items = [...free, ...pro];
	return { tokens, items: [...items, ...loadPages(pagesDir).map((page) => composedPage(page, items))] };
}
