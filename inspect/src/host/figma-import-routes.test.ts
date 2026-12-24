import { describe, expect, it } from 'vitest';
import { scanDesign } from '@feega/live-edit/design-system';
import { Styling } from '@feega/figma-components/emit-style';
import { studioScreens } from '@feega/figma-components/fixtures-screens';
import { Framework } from '@feega/figma-components/import-plan';
import { Routing } from '@feega/figma-components/page-files';
import { RootPage, type ProjectView } from './figma-components';
import { FigmaStep, figmaHost, type FigmaView } from './figma-import';

const LINK = 'https://www.figma.com/design/AbC123xyz/x';
const file = studioScreens((text, style) => ({ w: text.length * (style.fontSize ?? 14) * 0.55, h: style.lineHeightPx ?? 20 }));
const project: ProjectView = {
  tokens: [],
  existing: [],
  framework: Framework.Svelte,
  styling: Styling.ScopedCss,
  directory: 'src/lib/components/figma',
  publicDir: 'static',
  pages: { routing: Routing.SvelteKit, routesDir: 'src/routes', taken: ['home'], boards: [], root: RootPage.Free }
};

function setup() {
  const views: FigmaView[] = [];
  const waited: string[] = [];
  const releases: Array<() => void> = [];
  const host = figmaHost({
    api: {
      status: async () => ({ team: 'Acme', connected: true, connectedBy: 'Ada', canManage: true }),
      connect: async () => ({ redirectUrl: 'x' }),
      tokens: async () => ({ tokens: [], outcome: 'styles' }),
      components: async () => ({ file, variables: {}, images: {} })
    },
    signedIn: async () => true,
    shown: (view) => void views.push(view),
    openExternal: () => undefined,
    scan: async () => scanDesign([]),
    write: async () => ({ ok: true, count: 0, skipped: [] }),
    components: () => ({ project: async () => project, stored: async () => ({}), download: async () => ({ ok: false, reason: 'offline' }) }),
    answers: (route) => (waited.push(route), new Promise<void>((resolve) => releases.push(resolve)))
  });

  return { host, views, waited, release: () => releases.forEach((release) => release()) };
}

describe('opening the pages an import made', () => {
  it('shows the import as applied only once every page it made answers', async () => {
    const { host, views, waited, release } = setup();
    await host.diff(LINK);

    const applying = host.apply([]);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(waited).toContain('/home-2');
    expect(views.some((view) => view.step === FigmaStep.Applied)).toBe(false);

    release();
    await applying;

    expect(views[views.length - 1]!.step).toBe(FigmaStep.Applied);
  });
});
