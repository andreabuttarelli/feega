import { serializeComponent, type ComponentSpec, type Suggestable } from '../../../packages/boards/src/component';
import { MOUNT_PROPS } from '../messages';
import type { Controls } from './canvas-card';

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

export const liveMessageOf = (spec: ComponentSpec) => ({ type: MOUNT_PROPS, variants: spec.variants.map(({ name, props }) => ({ label: name, props })), row: { width: spec.width ?? 0, rev: revOf(spec) } });

export const suggestableOf = (controls: Controls): Suggestable[] => (controls ?? []).map((one) => ({ name: one.name, kind: one.kind, options: one.options as Suggestable['options'], default: one.default }));
