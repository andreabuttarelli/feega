import { fittedHeight, proPreviewUrl, type PreviewSize } from '../../../packages/library/src/live-preview';
import { ANY_COLLECTION, collectionChoices, inCollection, type CollectionChoice } from '../../../packages/library/src/collections';
import type { LibraryEntry } from '../messages';

export const LIBRARY_DRAG_TYPE = 'application/x-feega-library';

export const PAGE_WIDTH_PX = 1280;
export const PAGE_HEIGHT_PX = 800;
export const PREVIEW_RATIO = `${PAGE_WIDTH_PX} / ${PAGE_HEIGHT_PX}`;

export enum LibraryTab {
  Sections = 'section',
  Components = 'component',
  App = 'app',
  Pages = 'page'
}

export enum LibraryTheme {
  Light = 'light',
  Dark = 'dark'
}

export const TABS: { id: LibraryTab; label: string }[] = [
  { id: LibraryTab.Sections, label: 'Sections' },
  { id: LibraryTab.Components, label: 'Components' },
  { id: LibraryTab.App, label: 'App' },
  { id: LibraryTab.Pages, label: 'Pages' }
];

export enum Tier {
  All = 'all',
  Free = 'free',
  Pro = 'pro'
}

export const TIERS: { id: Tier; label: string }[] = [
  { id: Tier.All, label: 'All' },
  { id: Tier.Free, label: 'Free' },
  { id: Tier.Pro, label: 'Feega Teams' }
];

export type LibraryFilter = { kind: LibraryTab; query: string; collection: CollectionChoice; tier: Tier };

const haystack = (item: LibraryEntry) => `${item.name} ${item.description} ${item.tags.join(' ')}`.toLowerCase();

const needleOf = (filter: LibraryFilter) => filter.query.trim().toLowerCase();

const RULES: ((item: LibraryEntry, filter: LibraryFilter) => boolean)[] = [
  (item, filter) => needleOf(filter) !== '' || item.category === filter.kind,
  (item, filter) => haystack(item).includes(needleOf(filter)),
  (item, filter) => inCollection(item, filter.collection),
  (item, filter) => filter.tier === Tier.All || item.tier === filter.tier
];

const PAGE_CATEGORY = 'page';

export const pickable = (items: LibraryEntry[], query: string): LibraryEntry[] => {
  const needle = query.trim().toLowerCase();

  return items.filter((item) => item.category !== PAGE_CATEGORY && haystack(item).includes(needle));
};

export const visible = (items: LibraryEntry[], filter: LibraryFilter) => items.filter((item) => RULES.every((keeps) => keeps(item, filter)));

export const collectionOptions = (items: LibraryEntry[], filter: LibraryFilter) => collectionChoices(items, visible(items, { ...filter, collection: ANY_COLLECTION }));

export const framedPage = (item: LibraryEntry, theme: LibraryTheme) => item.page.replace('<html>', `<html data-theme="${theme}">`);

const PRO_TIER = 'pro';

export type LiveFrame = ({ src: string } | { srcdoc: string }) & { sandbox: string };

const REPORTS_ITS_SIZE = 'allow-scripts';
const MEASURED_FROM_OUTSIDE = 'allow-same-origin';

export const liveFrame = (item: LibraryEntry, theme: LibraryTheme): LiveFrame =>
  item.tier === PRO_TIER ? { src: `${proPreviewUrl(item.id)}#${theme}`, sandbox: REPORTS_ITS_SIZE } : { srcdoc: framedPage(item, theme), sandbox: MEASURED_FROM_OUTSIDE };

export function gridFrame(size: PreviewSize | undefined) {
  const height = fittedHeight(size?.height ?? PAGE_HEIGHT_PX, PAGE_HEIGHT_PX);
  return { height, top: (PAGE_HEIGHT_PX - height) / 2 };
}

export const scaleFor = (cardWidth: number) => cardWidth / PAGE_WIDTH_PX;

export const VIEWPORTS: { label: string; width: number }[] = [
  { label: 'Desktop', width: PAGE_WIDTH_PX },
  { label: 'Tablet', width: 768 },
  { label: 'Mobile', width: 390 }
];

const TEMPLATES_URL = 'https://www.feega.app/templates/';

export const templateUrl = (id: string) => `${TEMPLATES_URL}${id}`;
