import { describe, expect, it } from 'vitest';
import type { FigmaFile, FigmaNode } from '@feega/figma-components/figma-file';
import { Styling } from '@feega/figma-components/emit-style';
import { frame, solid } from '@feega/figma-components/fixtures';
import { Framework } from '@feega/figma-components/import-plan';
import { Routing } from '@feega/figma-components/page-files';
import { RootPage, figmaSource, openOffer, viewOf, type ProjectView } from './figma-components';

const project: ProjectView = {
  tokens: [],
  existing: [],
  framework: Framework.Svelte,
  styling: Styling.ScopedCss,
  directory: 'src/lib/components/figma',
  publicDir: 'static',
  pages: { routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [], boards: [], root: RootPage.Free }
};

const bare = (id: string): FigmaNode => ({ id, name: 'Vector', type: 'VECTOR', absoluteBoundingBox: { x: 0, y: 0, width: 16, height: 16 } });

const picture = (id: string, ref: string): FigmaNode => frame(id, 'Cover', { fills: [{ type: 'IMAGE', imageRef: ref }], absoluteBoundingBox: { x: 0, y: 0, width: 200, height: 100 } });

const file: FigmaFile = {
  document: {
    id: '0:0',
    name: 'Document',
    type: 'DOCUMENT',
    children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [{ ...frame('1:0', 'Home', { layoutMode: 'VERTICAL', absoluteBoundingBox: { x: 0, y: 0, width: 800, height: 600 }, fills: [solid('#ffffff')] }), children: [bare('2:1'), bare('2:2'), picture('2:3', 'aaaa1111'), picture('2:4', 'bbbb2222')] }] }]
  }
};

const view = async () => viewOf(await openOffer({ file, variables: {}, images: { aaaa1111: 'https://x/a', bbbb2222: 'https://x/b' } }, project, {}, async () => ({ ok: false, reason: 'Figma answered 403' })));

describe('the view of a file where the same layer repeats', () => {
  it('lists a repeated warning of a screen once', async () => {
    const [home] = (await view()).screens!;

    expect(new Set(home!.warnings).size).toBe(home!.warnings.length);
  });

  it('lists a repeated image failure once', async () => {
    const { failed } = (await view()).images;

    expect(failed).toEqual([{ layer: 'Cover', reason: 'Figma answered 403' }]);
  });
});

const words = (id: string, family: string): FigmaNode => ({ id, name: 'Label', type: 'TEXT', characters: 'Hi', style: { fontFamily: family, fontSize: 14 } });

describe('the fonts of a Figma file', () => {
  it('lists each family its text uses once, so the project can load them', () => {
    const typed: FigmaFile = { document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [{ ...frame('1:0', 'Home'), children: [words('2:1', 'Inter'), words('2:2', 'Inter'), words('2:3', 'Wanted Sans')] }] }] } };

    expect(figmaSource({ file: typed, variables: {}, images: {} }).fonts).toEqual(['Inter', 'Wanted Sans']);
  });
});
