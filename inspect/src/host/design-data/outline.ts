import type { DesignItem } from './types';

const TEXTS_SHOWN = 4;
const TEXT_LENGTH = 40;
const TREE_DEPTH = 3;
const CHILDREN_SHOWN = 40;

export type OutlineRow = { id: string; name: string; kind: string; size: string; holds: string };

export type TreeRow = { id: string; name: string; kind: string; size: string; text?: string; children?: TreeRow[]; more?: number };

const sizeOf = ({ width, height }: DesignItem): string => `${width === null ? '?' : Math.round(width)}x${height === null ? '?' : Math.round(height)}`;

const shortened = (text: string): string => (text.length > TEXT_LENGTH ? `${text.slice(0, TEXT_LENGTH)}...` : text);

const layersOf = (item: DesignItem): DesignItem[] => item.children.flatMap((child) => [child, ...layersOf(child)]);

function holdsOf(item: DesignItem): string {
  const layers = layersOf(item);
  const counts = new Map<string, number>();
  for (const { kind } of layers) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const texts = [item, ...layers].flatMap(({ text }) => (text?.trim() ? [`"${shortened(text.trim())}"`] : []));
  const counted = [...counts].map(([kind, count]) => `${count} ${kind}`).join(', ');

  return [counted || 'no layers', texts.slice(0, TEXTS_SHOWN).join(' ')].filter(Boolean).join('; ');
}

export const outlineOf = (items: DesignItem[]): OutlineRow[] => items.map((item) => ({ id: item.id, name: item.name, kind: item.reusable ? `reusable ${item.kind}` : item.kind, size: sizeOf(item), holds: holdsOf(item) }));

export const findItem = (items: DesignItem[], id: string): DesignItem | null => {
  for (const item of items) {
    const found = item.id === id ? item : findItem(item.children, id);
    if (found) {
      return found;
    }
  }

  return null;
};

export function treeOf(item: DesignItem, depth = TREE_DEPTH): TreeRow {
  const row: TreeRow = { id: item.id, name: item.name, kind: item.kind, size: sizeOf(item), ...(item.text && { text: shortened(item.text) }) };
  if (!item.children.length) {
    return row;
  }
  if (depth === 0) {
    return { ...row, more: item.children.length };
  }
  const hidden = item.children.length - CHILDREN_SHOWN;

  return { ...row, children: item.children.slice(0, CHILDREN_SHOWN).map((child) => treeOf(child, depth - 1)), ...(hidden > 0 && { more: hidden }) };
}
