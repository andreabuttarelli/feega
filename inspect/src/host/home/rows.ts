import { basename } from 'node:path';
import { HomeAction, type HomeRow } from '../../../../packages/home-ui/src/host';
import type { Found } from './scan';

export type KnownProject = { dir: string; at: number; framework: string };

const rowOf = ({ dir, at, framework }: KnownProject): HomeRow => ({ name: basename(dir), framework, dir, at, projectId: null, action: HomeAction.OpenLocal, browserUrl: null, cloneUrl: null, lines: [], active: false });

export function homeRowsOf(recents: KnownProject[], scanned: Found[]): HomeRow[] {
  const recentDirs = new Set(recents.map((recent) => recent.dir));
  const others = scanned.filter((found) => !recentDirs.has(found.dir));

  return [...recents, ...others].map(rowOf);
}
