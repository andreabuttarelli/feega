import type { ChangeRow } from '../messages';

export type ChangedFile = { path: string; ids: number[]; page: string | null; who: string };

const PAGE_FILE = /^\+?(page|index)\.[a-z]+$/i;
const HOME_ROUTE = '';

export const plural = (count: number): string => (count === 1 ? '1 file' : `${count} files`);

const whoOf = (change: ChangeRow): string => (change.agent ? 'Feego' : (change.by ?? 'you'));

export const filesOf = (changes: ChangeRow[]): ChangedFile[] => {
  const byPath = new Map<string, ChangedFile>();
  for (const change of changes) {
    for (const path of change.files) {
      const seen = byPath.get(path);
      byPath.set(path, { path, ids: [...(seen?.ids ?? []), change.id], page: seen?.page ?? change.page ?? null, who: seen?.who ?? whoOf(change) });
    }
  }

  return [...byPath.values()];
};

const stemOf = (path: string): string => {
  const name = path.split('/').pop() ?? path;
  const stem = name.replace(/\.[^.]+$/, '').replace(/^\+/, '');

  return stem.replace(/[-_.]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase() || name;
};

const routeOf = (path: string): string => {
  const parts = path.split('/').slice(0, -1).filter((part) => !part.startsWith('(') && part !== 'routes' && part !== 'src' && part !== 'app' && part !== 'pages');

  return parts.at(-1) ?? HOME_ROUTE;
};

export const titleOf = (file: ChangedFile): string => {
  const name = file.path.split('/').pop() ?? file.path;
  if (!PAGE_FILE.test(name)) {
    return stemOf(file.path);
  }
  const segment = file.page ? (file.page.split('/').filter(Boolean).at(-1) ?? HOME_ROUTE) : routeOf(file.path);

  return segment === HOME_ROUTE ? 'home page' : `${segment.replace(/[-_]/g, ' ')} page`;
};
