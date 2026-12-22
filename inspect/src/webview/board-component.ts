import { serializeComponent, type ComponentSpec, type Suggestable, type Variant } from '../../../packages/boards/src/component';
import { MOUNT_PROPS } from '../messages';
import type { Sides } from './board-area';
import { RENDERED_NOTHING, type Controls } from './canvas-card';

export type Cell = { index: number; label: string; x: number; y: number; width: number; height: number };

const isCell = (raw: unknown): raw is Cell => {
  const one = raw as Partial<Cell> | null;

  return !!one && typeof one.index === 'number' && typeof one.label === 'string' && [one.x, one.y, one.width, one.height].every((n) => typeof n === 'number');
};

export const cellsFrom = (raw: unknown): Cell[] => (Array.isArray(raw) ? raw.filter(isCell).map(({ index, label, x, y, width, height }) => ({ index, label, x, y, width, height })) : []);

export function variantAt(cells: Cell[], at: { x: number; y: number }): number | null {
  const sorted = [...cells].sort((a, b) => a.x - b.x);
  const left = sorted.filter((cell) => cell.x <= at.x && at.y >= cell.y);

  return left.length > 0 ? left[left.length - 1].index : null;
}

export function revOf(spec: ComponentSpec): string {
  let hash = 5381;
  for (const char of serializeComponent(spec)) {
    hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  }

  return (hash >>> 0).toString(36);
}

export const persistedSides = (spec: ComponentSpec): Sides => ({ w: Boolean(spec.area?.w), h: Boolean(spec.area?.h) });

export const rowRevOf = (spec: ComponentSpec, sides: Sides): string => `${revOf(spec)}${sides.w ? 'w' : ''}${sides.h ? 'h' : ''}`;

export const liveMessageOf = (spec: ComponentSpec, sides: Sides) => ({ type: MOUNT_PROPS, variants: spec.variants.map(({ name, props }) => ({ label: name, props })), row: { width: spec.width ?? 0, rev: rowRevOf(spec, sides), fixed: sides } });

export const suggestableOf = (controls: Controls): Suggestable[] => (controls ?? []).map((one) => ({ name: one.name, kind: one.kind, options: one.options as Suggestable['options'], default: one.default }));

export type Placed = { id: string; x: number; y: number; w: number; h: number };

const NAME_ROOM_PX = 72;

export function pushedBelow(items: Placed[], grown: Placed): Placed[] {
  const edge = grown.y + grown.h + NAME_ROOM_PX;
  const under = (one: Placed) => one.id !== grown.id && one.y > grown.y && one.y < edge && one.x < grown.x + grown.w && one.x + one.w > grown.x;

  return items.filter(under).map((one) => ({ ...one, y: edge }));
}

export type MissingNote = { title: string; detail: string; hint: string };

export function missingNote(name: string, reason: string, controls: Controls): MissingNote {
  if (reason === RENDERED_NOTHING) {
    return { title: name, detail: 'Rendered nothing with these props.', hint: 'Change its props in the right bar.' };
  }
  const required = (controls ?? []).filter((one) => one.required).map((one) => one.name);
  if (required.length > 0) {
    return { title: name, detail: `Needs props to draw: ${required.join(', ')}.`, hint: 'Fill them in the right bar.' };
  }

  return { title: name, detail: 'Cannot draw on its own.', hint: 'Write its props as JSON in the right bar.' };
}

export const hasSuggestions = (variants: Variant[]): boolean => variants.some((one) => Object.keys(one.props).length > 0);

export function propsFromJson(text: string): Record<string, unknown> | null {
  if (text.trim() === '') {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(text);

    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
