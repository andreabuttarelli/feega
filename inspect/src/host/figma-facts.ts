import { LAYOUT_FILE } from '../../../packages/boards/src/model';
import { RootPage } from './figma-components';
import type { PageRoute } from './page-route';

type Facts = { routes: Pick<PageRoute, 'route' | 'dynamic'>[]; boards: string[]; srcApp: boolean; root: RootPage };

const ROUTE_ROOT = /^\//;

const STARTER_MARKERS = [/Welcome to SvelteKit/, /svelte\.dev\/docs\/kit/, /Get started by editing/, /Welcome to Astro/, /Vite \+ (React|Svelte|Vue)/, /Edit <code>src\/App/];

export const rootPageOf = (source: string | null): RootPage => {
  if (source === null) {
    return RootPage.Free;
  }

  return STARTER_MARKERS.some((marker) => marker.test(source)) ? RootPage.Starter : RootPage.Yours;
};

const isTopLevel = (name: string) => name !== '' && !name.includes('/');

export function pagesFacts({ routes, boards, srcApp, root }: Facts): { taken: string[]; boards: string[]; srcApp: boolean; root: RootPage } {
  const taken = routes.filter((one) => !one.dynamic).map((one) => one.route.replace(ROUTE_ROOT, '')).filter(isTopLevel);

  return { taken: root === RootPage.Yours ? ['', ...taken] : taken, boards, srcApp, root };
}

export async function boardsOf(folders: string[], has: (path: string) => Promise<boolean>): Promise<string[]> {
  const kept = await Promise.all(folders.map(async (folder) => ((await has(`${folder}/${LAYOUT_FILE}`)) ? folder : null)));

  return kept.filter((folder): folder is string => folder !== null);
}
