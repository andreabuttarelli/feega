import { describe, expect, it } from 'vitest';
import { parseLayout } from '@feega/boards/model';
import { parseComponent } from '@feega/boards/component';
import { Styling } from '@feega/figma-components/emit-style';
import { studioScreens } from '@feega/figma-components/fixtures-screens';
import { Framework } from '@feega/figma-components/import-plan';
import { Routing } from '@feega/figma-components/page-files';
import { ScreenMode } from '@feega/figma-components/page-plan';
import { RootPage, draftsOf, editOffer, madeOf, openOffer, viewOf, type ProjectView } from './figma-components';
import { EditOp } from './figma-view';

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

const open = () => openOffer({ file, variables: {}, images: {} }, project, {}, async () => ({ ok: false, reason: 'offline' }));

describe('screens in the Figma import', () => {
  it('offers every screen as a page by default, with its route and a preview per size', async () => {
    const offer = await open();
    const rows = viewOf(offer).screens!;
    const home = rows.find((row) => row.name === 'Home')!;

    expect(rows.map((row) => row.mode)).toEqual(rows.map(() => ScreenMode.Page));
    expect([home.sizes, home.route, home.saved, home.clash]).toEqual([['desktop 1440', 'phone 390'], '/home', '/home-2', true]);
    expect(home.previews.map((preview) => preview.size)).toEqual(['desktop', 'phone']);
    expect(home.previews[0]!.html).toContain('Design in your codebase');
    expect(rows.find((row) => row.name === 'Pricing')!.clash).toBe(false);
  });

  it('writes nothing for a skipped screen and never overwrites a taken route', async () => {
    const offer = await open();
    for (const row of viewOf(offer).screens!) {
      editOffer(offer, '', { op: EditOp.Screen, id: row.id, mode: ScreenMode.Skip });
    }
    expect(draftsOf(offer).some((draft) => draft.path.startsWith('src/routes') || draft.path.startsWith('.feega/boards'))).toBe(false);

    editOffer(offer, '', { op: EditOp.Screen, id: 'screen-pricing', mode: ScreenMode.Page });
    editOffer(offer, '', { op: EditOp.Route, id: 'screen-pricing', route: '/home' });
    const paths = draftsOf(offer).map((draft) => draft.path);

    expect(paths).toContain('src/routes/home-2/+page.svelte');
    expect(paths).not.toContain('src/routes/home/+page.svelte');
    editOffer(offer, '', { op: EditOp.Route, id: 'screen-pricing', route: '/plans' });
    expect(draftsOf(offer).map((draft) => draft.path)).toContain('src/routes/plans/+page.svelte');
  });

  it('writes a page next to a taken route and a board with real frames and components in one set of drafts', async () => {
    const offer = await open();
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

  it('says which pages and boards were made, so the view can open them', async () => {
    const offer = await open();
    editOffer(offer, '', { op: EditOp.Screen, id: 'screen-sign-in', mode: ScreenMode.Board });
    editOffer(offer, '', { op: EditOp.Screen, id: 'screen-pricing', mode: ScreenMode.Skip });
    editOffer(offer, '', { op: EditOp.Screen, id: 'screen-landing-messy', mode: ScreenMode.Skip });
    const made = madeOf(offer, draftsOf(offer));

    expect(made.pages).toEqual([{ name: 'Home', route: '/home-2', previews: expect.any(Array) }]);
    expect(made.pages![0].previews.map((shot) => shot.size)).toEqual(['desktop', 'phone']);
    expect(made.boards).toEqual([{ id: 'sign-in', name: 'Sign in', previews: expect.any(Array) }]);
    expect(made.boards![0].previews).toHaveLength(1);
  });

  it('puts Home on the root when the project root is still the starter page', async () => {
    const starter: ProjectView = { ...project, pages: { ...project.pages!, taken: [], root: RootPage.Starter } };
    const offer = await openOffer({ file, variables: {}, images: {} }, starter, {}, async () => ({ ok: false, reason: 'offline' }));
    const home = viewOf(offer).screens!.find((row) => row.name === 'Home')!;

    expect([home.route, home.saved, home.clash, home.why]).toEqual(['/', '/', false, 'Replaces the framework starter page']);
    expect(draftsOf(offer).map((draft) => draft.path)).toContain('src/routes/+page.svelte');
  });

  it('keeps Home off the root when the project root is its own page, and says why', async () => {
    const owned: ProjectView = { ...project, pages: { ...project.pages!, taken: [], root: RootPage.Yours } };
    const offer = await openOffer({ file, variables: {}, images: {} }, owned, {}, async () => ({ ok: false, reason: 'offline' }));
    const home = viewOf(offer).screens!.find((row) => row.name === 'Home')!;

    expect([home.route, home.saved, home.why]).toEqual(['/home', '/home', 'Your own page owns /']);
  });
});
