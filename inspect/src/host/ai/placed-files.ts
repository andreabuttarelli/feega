import { isAbsolute, relative } from 'node:path';
import { inside } from '@feega/live-edit/live-ask';

const OUTSIDE = 'is outside the workspace';

export type Placed = { root: string; rel: string };

export const slice = (text: string, from?: number, count?: number): string => {
  if (from === undefined && count === undefined) {
    return text;
  }
  const start = Math.max((from ?? 1) - 1, 0);
  return text.split('\n').slice(start, count === undefined ? undefined : start + count).join('\n');
};

export const placed = (roots: string[], path: string): Placed => {
  const candidates = isAbsolute(path) ? roots : roots.slice(0, 1);
  for (const root of candidates) {
    const rel = isAbsolute(path) ? relative(root, path) : path;
    if (inside(root, rel)) {
      return { root, rel };
    }
  }

  throw new Error(`${path} ${OUTSIDE}`);
};
