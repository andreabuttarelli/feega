import type { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import type { ProjectToken } from '@feega/figma-components/tokens';
import { Layout, layoutOf } from '@feega/live-edit/library-insert';
import { existingOf } from './existing-components';
import type { ProjectView } from './figma-components';

type Deps = {
  packageJson: string | null;
  styling: Styling;
  tokens: ProjectToken[];
  rows: { name: string; file: string }[];
  read: (file: string) => Promise<string>;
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

export async function figmaProject({ packageJson, styling, tokens, rows, read }: Deps): Promise<ProjectView | null> {
  const layout = layoutOf(packageJson);
  const framework = layout && FRAMEWORK_OF[layout];
  if (!layout || !framework) {
    return null;
  }
  const directory = DIRECTORY_OF[framework];

  return {
    tokens,
    existing: await existingOf({ rows, read, directory, framework, libAlias: layout === Layout.SvelteKit }),
    framework,
    styling,
    directory,
    publicDir: PUBLIC_OF[layout] ?? DEFAULT_PUBLIC
  };
}
