import type { ComponentRow } from '../host/component-list';

export const COMPONENT_DRAG = 'application/x-feega-component';

export type DraggedComponent = { file: string; name: string };

const rank = (row: ComponentRow, needle: string): number => (row.name.toLowerCase().startsWith(needle) ? 0 : 1);

export function matchingRows(rows: ComponentRow[], query: string): ComponentRow[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return rows;
  }
  const found = rows.filter((row) => row.name.toLowerCase().includes(needle) || row.file.toLowerCase().includes(needle));

  return found.map((row, at) => ({ row, at })).sort((a, b) => rank(a.row, needle) - rank(b.row, needle) || a.at - b.at).map(({ row }) => row);
}

export function draggedComponent(transfer: { getData: (type: string) => string }): DraggedComponent | null {
  try {
    const raw = JSON.parse(transfer.getData(COMPONENT_DRAG));

    return typeof raw?.file === 'string' && typeof raw?.name === 'string' && !raw.file.startsWith('/') && !raw.file.split('/').includes('..') ? { file: raw.file, name: raw.name } : null;
  } catch {
    return null;
  }
}
