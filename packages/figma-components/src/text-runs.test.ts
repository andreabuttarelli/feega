import { describe, expect, it } from 'vitest';
import { Styling } from './emit-style';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, solid } from './fixtures';
import { Framework, planImport } from './import-plan';
import { Routing } from './page-files';
import { ScreenMode } from './page-plan';

const GREY = '#888888';

const text = (extra: Partial<FigmaNode>): FigmaNode => ({ id: '2:1', name: 'Line', type: 'TEXT', absoluteBoundingBox: { x: 0, y: 0, width: 200, height: 20 }, fills: [solid('#111111')], style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400 }, ...extra });

const pageOf = (line: FigmaNode): string => {
  const file: FigmaFile = { document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [{ ...frame('1:0', 'Home', { absoluteBoundingBox: { x: 0, y: 0, width: 800, height: 600 } }), children: [line] }] }] } };
  const { files } = planImport({ file, images: {}, tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/lib/components', pages: { picks: [{ id: 'screen-home', mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });

  return files.find((one) => /home\/\+page\.svelte$/.test(one.path))?.content ?? '';
};

describe('a Figma text with runs of their own style', () => {
  it('keeps the size and colour of each run', () => {
    const page = pageOf(text({ characters: 'Jeff  57 minutes ago', characterStyleOverrides: [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], styleOverrideTable: { '1': { fontSize: 10, fills: [solid(GREY)] } } }));

    expect(page).toContain('font-size: 14px;');
    expect(page).toContain('font-size: 10px;');
    expect(page).toContain(`color: ${GREY};`);
    expect(page).toContain('57 minutes ago');
  });

  it('stays one text when no run differs', () => {
    const page = pageOf(text({ characters: 'Plain', characterStyleOverrides: [0, 0, 0, 0, 0], styleOverrideTable: {} }));

    expect(page).toContain('Plain');
    expect(page).not.toContain('display: flex');
  });
});
