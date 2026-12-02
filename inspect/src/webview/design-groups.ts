import { Kind } from '@feega/live-edit/design-kind';
import type { DesignEdit } from '@feega/live-edit/design-system';
import type { DesignItem, DesignUse } from '../messages';

export type Group = { kind: Kind; title: string; items: DesignItem[] };

export type Draft = { value?: string; parts?: Record<string, string> };

const TITLES: [Kind, string][] = [
  [Kind.Colour, 'Colours'],
  [Kind.Font, 'Fonts'],
  [Kind.TextStyle, 'Text styles'],
  [Kind.Radius, 'Radii'],
  [Kind.Spacing, 'Spacing'],
  [Kind.Shadow, 'Shadows']
];

export const groupsOf = (items: DesignItem[]): Group[] =>
  TITLES.map(([kind, title]) => ({ kind, title, items: items.filter((i) => i.kind === kind) })).filter((g) => g.items.length);

export const placesLabel = (count: number) => (count === 0 ? 'unused' : count === 1 ? '1 place' : `${count} places`);

export const placeOf = (use: DesignUse) => `${use.file}:${use.line}:${use.col}`;

export const affectedOf = (item: DesignItem, parts: Record<string, string>): DesignUse[] => (item.parts ? item.uses.filter((u) => u.part in parts) : item.uses);

export function editOf(item: DesignItem, draft: Draft): DesignEdit {
  const typed = Object.entries(draft.parts ?? {}).filter(([part, value]) => value.trim() && value !== item.parts?.[part]);
  return item.parts ? { id: item.id, parts: Object.fromEntries(typed) } : { id: item.id, value: draft.value };
}
