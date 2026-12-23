import { LAYOUT_FILE } from '../../../packages/boards/src/model';
import type { PageRoute } from './page-route';

type Facts = { routes: Pick<PageRoute, 'route' | 'dynamic'>[]; boards: string[]; srcApp: boolean };

const ROUTE_ROOT = /^\//;

const isTopLevel = (name: string) => name !== '' && !name.includes('/');

export function pagesFacts({ routes, boards, srcApp }: Facts): { taken: string[]; boards: string[]; srcApp: boolean } {
  const taken = routes.filter((one) => !one.dynamic).map((one) => one.route.replace(ROUTE_ROOT, '')).filter(isTopLevel);

  return { taken, boards, srcApp };
}

export async function boardsOf(folders: string[], has: (path: string) => Promise<boolean>): Promise<string[]> {
  const kept = await Promise.all(folders.map(async (folder) => ((await has(`${folder}/${LAYOUT_FILE}`)) ? folder : null)));

  return kept.filter((folder): folder is string => folder !== null);
}
