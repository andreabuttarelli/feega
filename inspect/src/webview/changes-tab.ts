import type { ChangeRow } from '../messages';

export type ChangedFile = { path: string; ids: number[] };

export const filesOf = (changes: ChangeRow[]): ChangedFile[] => {
  const byPath = new Map<string, number[]>();
  for (const change of changes) {
    for (const path of change.files) {
      byPath.set(path, [...(byPath.get(path) ?? []), change.id]);
    }
  }

  return [...byPath].map(([path, ids]) => ({ path, ids }));
};

export const plural = (count: number): string => (count === 1 ? '1 file' : `${count} files`);

export const titleOf = (path: string): string => {
  const name = path.split('/').pop() ?? path;
  const stem = name.replace(/\.[^.]+$/, '').replace(/^\+/, '');

  return stem.replace(/[-_.]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase() || name;
};
