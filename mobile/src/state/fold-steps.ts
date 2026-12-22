import { ItemKind } from '../transport/types';
import type { Row } from './detail';

export type Folded = { rows: Row[]; steps: Record<string, number> };

const toolOf = (row: Row) => (row.item.kind === ItemKind.Tool ? row.item.tool : null);

export function foldSteps(rows: Row[], open: ReadonlySet<string>): Folded {
  const keyOfTool = new Map(rows.flatMap((row) => (toolOf(row) ? [[toolOf(row)!.id, row.key] as const] : [])));
  const steps: Record<string, number> = {};

  const parentKey = (row: Row): string | undefined => {
    const parent = toolOf(row)?.parent;

    return parent ? keyOfTool.get(parent) : undefined;
  };

  rows.forEach((row) => {
    const parent = parentKey(row);
    parent && (steps[parent] = (steps[parent] ?? 0) + 1);
  });

  return { rows: rows.filter((row) => !parentKey(row) || open.has(parentKey(row)!)), steps };
}
