import { describe, expect, it } from 'vitest';
import { Styling } from './emit-style';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, solid } from './fixtures';
import { Framework, planImport } from './import-plan';
import { Routing } from './page-files';
import { ScreenMode } from './page-plan';

const ARROW = 'M2 8L14 8M9 3L14 8L9 13';
const BLUE = '#2563eb';

const fileWith = (...children: FigmaNode[]): FigmaFile => ({
  document: {
    id: '0:0',
    name: 'Document',
    type: 'DOCUMENT',
    children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [{ ...frame('1:0', 'Home', { layoutMode: 'VERTICAL', layoutSizingHorizontal: 'FIXED', layoutSizingVertical: 'FIXED', absoluteBoundingBox: { x: 0, y: 0, width: 800, height: 600 } }), children }] }]
  }
});

const pageOf = (file: FigmaFile) => {
  const { files, warnings } = planImport({ file, images: {}, tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/lib/components', pages: { picks: [{ id: 'screen-home', mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });

  return { page: files.find((one) => /home\/\+page\.svelte$/.test(one.path))?.content ?? '', warnings };
};

const strokeOnly = (id: string): FigmaNode => ({ id, name: 'arrow', type: 'VECTOR', fillGeometry: [], strokeGeometry: [{ path: ARROW, windingRule: 'NONZERO' }], fills: [], strokes: [solid(BLUE)], strokeWeight: 2, absoluteBoundingBox: { x: 0, y: 0, width: 16, height: 16 } });

describe('vectors as Figma really sends them', () => {
  it('a vector drawn with a stroke only keeps its shape, filled with the stroke colour', () => {
    const { page, warnings } = pageOf(fileWith(strokeOnly('2:1')));

    expect(page).toContain(ARROW);
    expect(page).toContain(BLUE);
    expect(warnings.filter((warning) => warning.includes('without readable geometry'))).toEqual([]);
  });
});
