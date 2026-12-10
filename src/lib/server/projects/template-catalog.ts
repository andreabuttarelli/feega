import type { Catalog, CatalogFile, CatalogFramework, CatalogItem } from '../../../../packages/library/src/catalog';
import { componentName } from '../../../../packages/library/src';
import { TEMPLATES } from '../../../../cli/lib/scaffold/templates';
import tokens from '../../../../packages/library/tokens.css?raw';

const FRAMEWORKS: CatalogFramework[] = ['svelte', 'react', 'vue', 'astro'];

type Manifest = Pick<CatalogItem, 'id' | 'fonts' | 'tier'>;

const MANIFESTS = import.meta.glob<Manifest>('../../../../packages/library/items/*/manifest.json', { eager: true, import: 'default' });

const SOURCES = import.meta.glob<string>('../../../../packages/library/items/*/{svelte,react,vue,astro}/*', { query: '?raw', import: 'default' });

const NAMED = new Set(Object.values(TEMPLATES).flat());

const filesOf = async (id: string, framework: CatalogFramework): Promise<CatalogFile[]> => {
  const dir = `/items/${id}/${framework}/`;
  const paths = Object.keys(SOURCES).filter((path) => path.includes(dir));

  return Promise.all(paths.map(async (path) => ({ name: path.slice(path.lastIndexOf('/') + 1), text: await SOURCES[path]() })));
};

async function itemOf(manifest: Manifest): Promise<CatalogItem> {
  const entries = await Promise.all(FRAMEWORKS.map(async (framework) => [framework, await filesOf(manifest.id, framework)] as const));

  return { ...manifest, component: componentName(manifest.id), files: Object.fromEntries(entries), page: '', parts: [] } as unknown as CatalogItem;
}

export async function templateCatalog(): Promise<Catalog> {
  const named = Object.values(MANIFESTS).filter((manifest) => NAMED.has(manifest.id));

  return { tokens, items: await Promise.all(named.map(itemOf)) };
}
