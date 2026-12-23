import { describe, expect, it } from 'vitest';
import { parseLayout } from '@feega/boards/model';
import { parseComponent } from '@feega/boards/component';
import { Styling } from '@feega/figma-components/emit-style';
import { studioScreens } from '@feega/figma-components/fixtures-screens';
import { Framework } from '@feega/figma-components/import-plan';
import { Routing } from '@feega/figma-components/page-files';
import { ScreenMode } from '@feega/figma-components/page-plan';
import { draftsOf, editOffer, openOffer, viewOf, type ProjectView } from './figma-components';
import { EditOp } from './figma-view';

const file = studioScreens((text, style) => ({ w: text.length * (style.fontSize ?? 14) * 0.55, h: style.lineHeightPx ?? 20 }));

const project: ProjectView = {
  tokens: [],
  existing: [],
  framework: Framework.Svelte,
  styling: Styling.ScopedCss,
  directory: 'src/lib/components/figma',
  publicDir: 'static',
  pages: { routing: Routing.SvelteKit, routesDir: 'src/routes', taken: ['home'], boards: [] }
};

const open = () => openOffer({ file, variables: {}, images: {} }, project, {}, async () => ({ ok: false, reason: 'offline' }));

describe('screens in the Figma import', () => {
  it('lists the screens with their sizes and writes nothing until one is chosen', async () => {
    const offer = await open();

    expect(viewOf(offer).screens!.map((row) => [row.name, row.sizes, row.mode])).toContainEqual(['Home', ['desktop 1440', 'phone 390'], ScreenMode.Skip]);
    expect(draftsOf(offer).some((draft) => draft.path.startsWith('src/routes') || draft.path.startsWith('.feega/boards'))).toBe(false);
  });

  it('writes a page next to a taken route and a board with real frames and components in one set of drafts', async () => {
    const offer = await open();
    editOffer(offer, '', { op: EditOp.Screen, id: 'screen-home', mode: ScreenMode.Page });
    editOffer(offer, '', { op: EditOp.Screen, id: 'screen-pricing', mode: ScreenMode.Board });
    const drafts = draftsOf(offer);
    const paths = drafts.map((draft) => draft.path);

    expect(paths).toContain('src/routes/home-2/+page.svelte');
    const layout = parseLayout(drafts.find((draft) => draft.path === '.feega/boards/pricing/board.json')!.content, '');
    expect(layout.items.map((item) => item.kind)).toContain('frame');
    expect(layout.items.some((item) => item.kind === 'component')).toBe(true);
    const component = layout.items.find((item) => item.kind === 'component')!;
    const spec = parseComponent(drafts.find((draft) => draft.path.endsWith(component.source))!.content)!;
    expect(paths).toContain(spec.file);
  });
});
