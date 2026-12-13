import { Kind } from '@feega/live-edit/design-kind';
import type { DesignEdit } from '@feega/live-edit/design-system';
import type { DesignItem, DesignUse } from '../messages';

export enum Section {
  Colours = 'Colours',
  RawColours = 'Raw colours',
  Fonts = 'Fonts',
  TextStyles = 'Text styles',
  FontSizes = 'Font sizes',
  Radii = 'Radii',
  Spacing = 'Spacing',
  Shadows = 'Shadows',
  Other = 'Other',
  Typography = 'Typography',
  RepeatedOneOffs = 'Repeated one-offs',
  LoadedFonts = 'Loaded fonts',
  Components = 'Components'
}

enum PageUnit {
  Rows = 'rows',
  Items = 'items'
}

type Page = { unit: PageUnit; count: number };

const rows = (count: number): Page => ({ unit: PageUnit.Rows, count });
const items = (count: number): Page => ({ unit: PageUnit.Items, count });

const PAGE: Record<Section, Page> = {
  [Section.Colours]: rows(2),
  [Section.RawColours]: rows(2),
  [Section.Fonts]: items(6),
  [Section.TextStyles]: items(8),
  [Section.FontSizes]: items(8),
  [Section.Radii]: rows(2),
  [Section.Spacing]: rows(2),
  [Section.Shadows]: rows(2),
  [Section.Other]: items(8),
  [Section.Typography]: items(8),
  [Section.RepeatedOneOffs]: items(6),
  [Section.LoadedFonts]: items(6),
  [Section.Components]: items(6)
};

export const FALLBACK_COLUMNS = 6;

export const isGrid = (section: Section) => PAGE[section].unit === PageUnit.Rows;

export const pageSizeOf = (section: Section, columns: number) => {
  const page = PAGE[section];

  return page.unit === PageUnit.Rows ? page.count * columns : page.count;
};

export type Group = { kind: Kind; title: Section; items: DesignItem[] };

export type Draft = { value?: string; parts?: Record<string, string> };

const TITLES: [Kind, Section][] = [
  [Kind.Colour, Section.Colours],
  [Kind.Font, Section.Fonts],
  [Kind.TextStyle, Section.TextStyles],
  [Kind.Size, Section.FontSizes],
  [Kind.Radius, Section.Radii],
  [Kind.Spacing, Section.Spacing],
  [Kind.Shadow, Section.Shadows],
  [Kind.Other, Section.Other]
];

function splitRaw(group: Group): Group[] {
  const tokens = group.items.filter((i) => i.token);
  const raw = group.items.filter((i) => !i.token);

  return group.kind === Kind.Colour && tokens.length && raw.length ? [{ ...group, items: tokens }, { ...group, title: Section.RawColours, items: raw }] : [group];
}

export const groupsOf = (items: DesignItem[]): Group[] =>
  TITLES.map(([kind, title]) => ({ kind, title, items: items.filter((i) => i.kind === kind) }))
    .filter((g) => g.items.length)
    .flatMap(splitRaw);

export const placesLabel = (count: number) => (count === 0 ? 'unused' : count === 1 ? '1 place' : `${count} places`);

export const placeOf = (use: DesignUse) => `${use.file}:${use.line}:${use.col}`;

export const affectedOf = (item: DesignItem, parts: Record<string, string>): DesignUse[] => (item.parts ? item.uses.filter((u) => u.part in parts) : item.uses);

export function editOf(item: DesignItem, draft: Draft): DesignEdit {
  const typed = Object.entries(draft.parts ?? {}).filter(([part, value]) => value.trim() && value !== item.parts?.[part]);
  return item.parts ? { id: item.id, parts: Object.fromEntries(typed) } : { id: item.id, value: draft.value };
}

export type TokenChange = { value: string; loads?: string };

export const tokenEditOf = (item: DesignItem, mode: string, change: TokenChange): DesignEdit => ({ id: item.id, mode, ...change });

export const USES_SHOWN = 5;

export const usesShown = (uses: DesignUse[], expanded: boolean) => (expanded ? uses : uses.slice(0, USES_SHOWN));

export const seeMoreLabel = (count: number) => `See ${count - USES_SHOWN} more`;

export function placeParts(use: DesignUse): { dir: string; name: string; position: string } {
  const cut = use.file.lastIndexOf('/') + 1;

  return { dir: use.file.slice(0, cut), name: use.file.slice(cut), position: `:${use.line}:${use.col}` };
}
