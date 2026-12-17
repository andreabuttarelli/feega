import type { ComponentRow } from '../host/component-list';
import type { Focus } from './focus';
import type { PropValue } from './prop-controls';

export const componentFocus = (row: Pick<ComponentRow, 'name' | 'file'>, props?: Record<string, PropValue>): Focus => ({ name: row.name, source: { file: row.file, line: 1, col: 1 }, index: 0, usage: null, alone: true, ...(props ? { props } : {}) });

export const keyOfComponent = (row: ComponentRow) => `${row.file}::${row.name}`;

export const keyOfFocus = (focus: Focus) => `${focus.source.file}::${focus.name}`;

export const exampleLabel = (example: { file: string; line: number }) => `${example.file.split('/').slice(-2).join('/')}:${example.line}`;

export const ROOT_FOLDER = 'src';

export type FolderGroup = { folder: string; rows: ComponentRow[] };

export function folderGroups(rows: ComponentRow[]): FolderGroup[] {
  const byFolder = Map.groupBy(rows, (row) => row.folder || ROOT_FOLDER);

  return [...byFolder]
    .map(([folder, grouped]) => ({ folder, rows: grouped.toSorted((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => Number(b.folder === ROOT_FOLDER) - Number(a.folder === ROOT_FOLDER) || a.folder.localeCompare(b.folder));
}
