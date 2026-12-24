import tokens from '../../../../packages/library/tokens.css?raw';
import type { ChoiceOption } from '../../../../packages/swipe-model/src';
import type { ChoiceStep, Picked } from './choices.svelte';

const MARKUP = import.meta.glob('../../../../packages/library/items/*/html/index.html', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const STYLES = import.meta.glob('../../../../packages/library/items/*/html/style.css', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const MANIFESTS = import.meta.glob('../../../../packages/library/pages/*/manifest.json', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;

const LOOK_PAGES = ['landing', 'glitch-landing', 'retro-web'];
const ITEMS = '../../../../packages/library/items';
const PAGES = '../../../../packages/library/pages';

type PageManifest = { id: string; name: string; parts: string[] };

type Layout = { label: string; keep: (parts: string[]) => string[] };

const LAYOUTS: Layout[] = [
  { label: 'short', keep: (parts) => [parts[0], parts[1], parts[parts.length - 1]] },
  { label: 'full', keep: (parts) => parts },
  { label: 'light', keep: (parts) => parts.filter((_, at) => at % 2 === 0 || at === parts.length - 1) }
];

const partOf = async (id: string): Promise<{ html: string; css: string } | null> => {
  const html = MARKUP[`${ITEMS}/${id}/html/index.html`];
  const css = STYLES[`${ITEMS}/${id}/html/style.css`];

  return html && css ? { html: await html(), css: await css() } : null;
};

async function pageOf(partIds: string[]): Promise<string> {
  const parts = (await Promise.all(partIds.map(partOf))).filter((part) => part !== null);
  const css = [...new Set(parts.flatMap((part) => part.css.split('\n')))].join('\n');

  return `<!doctype html><html data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${tokens}\n${css}\nbody{margin:0}</style></head><body>${parts.map((part) => part.html).join('\n')}</body></html>`;
}

const manifestOf = async (id: string): Promise<PageManifest | null> => {
  const load = MANIFESTS[`${PAGES}/${id}/manifest.json`];

  return load ? (JSON.parse(await load()) as PageManifest) : null;
};

async function lookOption(id: string): Promise<ChoiceOption | null> {
  const manifest = await manifestOf(id);

  return manifest ? { id: manifest.id, label: manifest.name.toLowerCase(), page: await pageOf(manifest.parts) } : null;
}

async function layoutStep(lookId: string): Promise<ChoiceStep | null> {
  const manifest = await manifestOf(lookId);
  if (!manifest) {
    return null;
  }

  const options = await Promise.all(LAYOUTS.map(async (layout) => ({ id: `${lookId}-${layout.label}`, label: `${manifest.name.toLowerCase()}, ${layout.label}`, page: await pageOf(layout.keep(manifest.parts)) })));

  return { question: 'which layout?', options };
}

export const firstStep = async (): Promise<ChoiceStep> => ({ question: 'which look?', options: (await Promise.all(LOOK_PAGES.map(lookOption))).filter((one) => one !== null) });

export const nextStep = async (picked: Picked[]): Promise<ChoiceStep | null> => (picked.length === 1 ? layoutStep(picked[0].option.id) : null);
