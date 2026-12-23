import type { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import type { ProjectToken } from '@feega/figma-components/tokens';
import { Routing } from '@feega/figma-components/page-files';
import { Layout, layoutOf } from '@feega/live-edit/library-insert';
import { existingOf } from './existing-components';
import type { ProjectView, RootPage } from './figma-components';

type Deps = {
  packageJson: string | null;
  styling: Styling;
  tokens: ProjectToken[];
  rows: { name: string; file: string }[];
  read: (file: string) => Promise<string>;
  pages?: { taken: string[]; boards: string[]; srcApp: boolean; root: RootPage };
};

const FRAMEWORK_OF: Partial<Record<Layout, Framework>> = {
  [Layout.React]: Framework.React,
  [Layout.Next]: Framework.React,
  [Layout.Svelte]: Framework.Svelte,
  [Layout.SvelteKit]: Framework.Svelte
};

const DIRECTORY_OF: Record<Framework, string> = { [Framework.React]: 'src/components/figma', [Framework.Svelte]: 'src/lib/components/figma' };

const PUBLIC_OF: Partial<Record<Layout, string>> = { [Layout.SvelteKit]: 'static' };

const DEFAULT_PUBLIC = 'public';

const ROUTING_OF: Partial<Record<Layout, { routing: Routing; routesDir: (srcApp: boolean) => string }>> = {
  [Layout.SvelteKit]: { routing: Routing.SvelteKit, routesDir: () => 'src/routes' },
  [Layout.Next]: { routing: Routing.NextApp, routesDir: (srcApp) => (srcApp ? 'src/app' : 'app') },
  [Layout.React]: { routing: Routing.Pages, routesDir: () => 'src/pages' },
  [Layout.Svelte]: { routing: Routing.Pages, routesDir: () => 'src/pages' }
};

export async function figmaProject({ packageJson, styling, tokens, rows, read, pages }: Deps): Promise<ProjectView | null> {
  const layout = layoutOf(packageJson);
  const framework = layout && FRAMEWORK_OF[layout];
  if (!layout || !framework) {
    return null;
  }
  const directory = DIRECTORY_OF[framework];
  const route = ROUTING_OF[layout];

  return {
    tokens,
    existing: await existingOf({ rows, read, directory, framework, libAlias: layout === Layout.SvelteKit }),
    framework,
    styling,
    directory,
    publicDir: PUBLIC_OF[layout] ?? DEFAULT_PUBLIC,
    ...(pages && route && { pages: { routing: route.routing, routesDir: route.routesDir(pages.srcApp), taken: pages.taken, boards: pages.boards, root: pages.root } })
  };
}
