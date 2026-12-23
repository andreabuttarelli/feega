import { describe, expect, it } from 'vitest';
import { Styling } from './emit-style';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, solid } from './fixtures';
import { Framework, planImport } from './import-plan';
import { Routing } from './page-files';
import { ScreenMode } from './page-plan';

const BLUE = '#2563eb';

const fileWith = (...children: FigmaNode[]): FigmaFile => ({
  document: {
    id: '0:0',
    name: 'Document',
    type: 'DOCUMENT',
    children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [{ ...frame('1:0', 'Home', { absoluteBoundingBox: { x: 0, y: 0, width: 800, height: 600 } }), children }] }]
  }
});

const pageOf = (file: FigmaFile) => {
  const { files } = planImport({ file, images: {}, tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/lib/components', pages: { picks: [{ id: 'screen-home', mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });

  return files.find((one) => /home\/\+page\.svelte$/.test(one.path))?.content ?? '';
};

const free = (id: string, name: string, x: number, y: number, size: number, children: FigmaNode[]): FigmaNode => ({ ...frame(id, name, { absoluteBoundingBox: { x, y, width: size, height: size } }), children });

const dot = (id: string, x: number, y: number): FigmaNode => ({ id, name: 'dot', type: 'ELLIPSE', fillGeometry: [{ path: 'M4 0A4 4 0 1 1 0 4A4 4 0 0 1 4 0Z' }], fills: [solid(BLUE)], absoluteBoundingBox: { x, y, width: 8, height: 8 } });

const styleOf = (page: string) => page.slice(page.indexOf('<style>'));

describe('free positioned containers as Figma really sends them', () => {
  it('a container inside a free frame stays absolute, at its own size', () => {
    const css = styleOf(pageOf(fileWith(free('2:1', 'badge', 40, 50, 18, [dot('2:2', 41, 51)]))));

    expect(css).toMatch(/\.home-page__badge \{[^}]*position: absolute/);
    expect(css).not.toMatch(/\.home-page__badge \{[^}]*position: relative/);
    expect(css).not.toMatch(/\.home-page__badge \{[^}]*width: 100%/);
    expect(css).toMatch(/\.home-page__badge \{[^}]*width: 18px/);
  });

  it('a stroke outline is not clipped by its own box', () => {
    const outline: FigmaNode = { id: '2:1', name: 'arrow', type: 'VECTOR', fillGeometry: [], strokeGeometry: [{ path: 'M0 -1L8 -1L8 1L0 1Z' }], strokes: [solid(BLUE)], absoluteBoundingBox: { x: 0, y: 0, width: 8, height: 0 } };

    expect(pageOf(fileWith(outline))).toContain('overflow="visible"');
  });

  it('a rotated line keeps its own size and turns around its centre', () => {
    const line: FigmaNode = { id: '2:3', name: 'rule', type: 'VECTOR', size: { x: 80, y: 0 }, relativeTransform: [[0, -1, 100], [1, 0, 20]], fillGeometry: [], strokeGeometry: [{ path: 'M0 0.5L80 0.5L80 -0.5L0 -0.5Z' }], strokes: [solid(BLUE)], absoluteBoundingBox: { x: 100, y: 20, width: 0, height: 80 } };
    const page = pageOf(fileWith(line));

    expect(page).toContain('width="80"');
    expect(page).toMatch(/transform: matrix\(0, 1, -1, 0, 0, 0\)/);
    expect(page).toMatch(/left: 60px/);
    expect(page).toMatch(/top: 60px/);
  });
});
