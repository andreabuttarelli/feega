import { describe, expect, it } from 'vitest';
import { AddStyle } from '@feega/live-edit/add-node';
import { DesignTool } from '../design-tool';
import { designMarkup } from '../design-paste/emit';
import { penpotScene } from './penpot-scene';
import CHECKBOX_FILE from './penpot-checkbox.fixture.json';

const ROOT = '00000000-0000-0000-0000-000000000000';
const SVELTE = 'src/lib/Form.svelte';
const CHECKBOX_BOARD = '94fc6210-d1e9-804c-8008-c1682f4ed665';
const SVG_POINT = /(-?[\d.]+),(-?[\d.]+)/g;
const CURVE_HANDLE_SLACK = 1;

const leaf = (text: string, extra: Record<string, unknown> = {}) => ({ text, fontFamily: 'Inter', fontSize: '14', fontWeight: '400', fontStyle: 'normal', lineHeight: '1.2', letterSpacing: '0', fills: [{ fillColor: '#111111', fillOpacity: 1 }], ...extra });
const content = (...leaves: object[]) => ({ type: 'root', children: [{ type: 'paragraph-set', children: [{ type: 'paragraph', textAlign: 'left', children: leaves }] }] });

const OBJECTS: Record<string, Record<string, unknown>> = {
  [ROOT]: { id: ROOT, type: 'frame', name: 'Root Frame', shapes: ['checkbox', 'card', 'grid', 'empty'] },
  checkbox: { id: 'checkbox', type: 'frame', name: 'Checkbox', parentId: ROOT, x: 100, y: 100, width: 120, height: 24, layout: 'flex', layoutFlexDir: 'row', layoutGap: { rowGap: 8, columnGap: 8 }, layoutAlignItems: 'center', layoutItemHSizing: 'auto', layoutItemVSizing: 'auto', componentId: 'c1', fills: [], shapes: ['label', 'box'] },
  box: { id: 'box', type: 'rect', name: 'Box', parentId: 'checkbox', x: 100, y: 104, width: 16, height: 16, r1: 4, r2: 4, r3: 4, r4: 4, fills: [{ fillColor: '#ffffff', fillOpacity: 1 }], strokes: [{ strokeColor: '#333333', strokeOpacity: 1, strokeWidth: 1, strokeAlignment: 'inner' }] },
  label: { id: 'label', type: 'text', name: 'Label', parentId: 'checkbox', x: 124, y: 100, width: 96, height: 24, growType: 'auto-width', content: content(leaf('Accetto {tutto}')) },
  card: { id: 'card', type: 'frame', name: 'Card', parentId: ROOT, x: 0, y: 300, width: 200, height: 100, opacity: 0.5, fills: [{ fillColor: '#ff0000', fillOpacity: 0.5 }], shadow: [{ style: 'drop-shadow', offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { color: '#000000', opacity: 0.25 } }], shapes: ['dot', 'photo', 'ghost', 'icon'] },
  dot: { id: 'dot', type: 'circle', name: 'Dot', parentId: 'card', x: 10, y: 310, width: 8, height: 8, rotation: 45, fills: [{ fillColor: '#00ff00', fillOpacity: 1 }] },
  photo: { id: 'photo', type: 'image', name: 'Photo', parentId: 'card', x: 20, y: 320, width: 40, height: 40 },
  ghost: { id: 'ghost', type: 'rect', name: 'Ghost', parentId: 'card', x: 0, y: 300, width: 5, height: 5, hidden: true },
  icon: { id: 'icon', type: 'path', name: 'Icon', parentId: 'card', x: 150, y: 310, width: 10, height: 10, fills: [{ fillColor: '#0000ff', fillOpacity: 1 }], content: 'M150,310L160,320C155,322,152,321,150,320Z' },
  grid: { id: 'grid', type: 'frame', name: 'Grid', parentId: ROOT, x: 0, y: 500, width: 300, height: 100, showContent: true, layout: 'grid', layoutGridColumns: [{ type: 'fixed', value: 120 }, { type: 'flex', value: 1 }], layoutGridRows: [{ type: 'auto' }], layoutGap: { rowGap: 0, columnGap: 12 }, layoutPadding: { p1: 4, p2: 8, p3: 4, p4: 8 }, shapes: ['cell'] },
  cell: { id: 'cell', type: 'text', name: 'Cell', parentId: 'grid', x: 8, y: 504, width: 120, height: 20, growType: 'fixed', content: content(leaf('A', { fontWeight: '700', fontStyle: 'italic' })) },
  empty: { id: 'empty', type: 'frame', name: 'Empty', parentId: ROOT, x: 0, y: 700, width: 10, height: 10, shapes: ['hiddenOnly'] },
  hiddenOnly: { id: 'hiddenOnly', type: 'rect', name: 'Hidden', parentId: 'empty', x: 0, y: 700, width: 10, height: 10, hidden: true }
};

const FILE = { data: { pages: ['p1'], pagesIndex: { p1: { id: 'p1', name: 'Page', objects: OBJECTS } } } };

const tailwind = (board: string) => designMarkup(penpotScene(FILE, board)!.nodes, { file: SVELTE, style: AddStyle.Tailwind }, DesignTool.Penpot)?.markup;
const plain = (board: string) => designMarkup(penpotScene(FILE, board)!.nodes, { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot);

describe('a Penpot board in code', () => {
  it('writes a component with a flex row, a gap and its text', () => {
    expect(tailwind('checkbox')).toBe(
      [
        '<div class="flex gap-2 items-center overflow-hidden">',
        '  <div class="w-4 h-4 bg-[#ffffff] rounded-[4px] [outline:1px_solid_#333333] [outline-offset:-1px]"></div>',
        '  <p class="m-0 [white-space:nowrap] text-[#111111] font-[\'Inter\',sans-serif] text-[14px] leading-[1.2]">Accetto &#123;tutto&#125;</p>',
        '</div>'
      ].join('\n')
    );
  });

  it('places free children, rounds circles, skips images and hidden layers, draws paths', () => {
    const out = plain('card')!;

    expect(out.markup).toBe(
      ['<div class="card-card">', '  <div class="dot-card"></div>', '  <svg class="icon-card" viewBox="0 0 10 10" fill="none">', '    <path d="M0,0L10,10C5,12,2,11,0,10Z" fill="#0000ff" />', '  </svg>', '</div>'].join('\n')
    );
    expect(out.sheet?.css).toContain('.card-card {\n  position: relative;\n  width: 200px;\n  max-width: 100%;\n  height: 100px;\n  background-color: rgba(255, 0, 0, 0.5);\n  box-shadow: 0px 2px 4px 0px rgba(0, 0, 0, 0.25);\n  overflow: hidden;\n  opacity: 0.5;\n}');
    expect(out.sheet?.css).toContain('.dot-card {\n  position: absolute;\n  left: 10px;\n  top: 10px;\n  transform: rotate(45deg);\n  width: 8px;\n  height: 8px;\n  background-color: #00ff00;\n  border-radius: 50%;\n}');
    expect(penpotScene(FILE, 'card')?.leftOut).toBe(1);
  });

  it('writes a grid with its tracks, gaps and padding', () => {
    expect(plain('grid')?.sheet?.css).toContain('.grid-grid {\n  display: grid;\n  grid-template-columns: 120px 1fr;\n  grid-template-rows: auto;\n  column-gap: 12px;\n  padding: 4px 8px 4px 8px;\n  width: 300px;\n  max-width: 100%;\n  height: 100px;\n}');
    expect(plain('grid')?.sheet?.css).toContain('font-weight: 700;\n  font-style: italic;');
  });

  it('finds nothing to write in a board of hidden layers, and no board that is not there', () => {
    expect(penpotScene(FILE, 'empty')).toEqual({ nodes: [], leftOut: 0, sheetId: 'empty' });
    expect(penpotScene(FILE, 'nope')).toBeNull();
  });

  it('draws the icon of a real Penpot file inside its own box', () => {
    const markup = designMarkup(penpotScene(CHECKBOX_FILE, CHECKBOX_BOARD)!.nodes, { file: SVELTE, style: AddStyle.Tailwind }, DesignTool.Penpot)!.markup;
    const [, width, height] = markup.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!.map(Number);
    const points = [...markup.matchAll(SVG_POINT)].map(([, x, y]) => [Number(x), Number(y)]);

    expect(width).toBeGreaterThan(0);
    expect(points.every(([x, y]) => x >= -CURVE_HANDLE_SLACK && x <= width + CURVE_HANDLE_SLACK && y >= -CURVE_HANDLE_SLACK && y <= height + CURVE_HANDLE_SLACK)).toBe(true);
  });

  it('keeps the upper case a text layer asks for', () => {
    const shouted = { data: { pages: ['p1'], pagesIndex: { p1: { id: 'p1', name: 'Page', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['b'] }, b: { id: 'b', type: 'frame', name: 'B', parentId: ROOT, x: 0, y: 0, width: 50, height: 20, shapes: ['t'] }, t: { id: 't', type: 'text', name: 'T', parentId: 'b', x: 0, y: 0, width: 50, height: 20, growType: 'auto-width', content: content(leaf('new', { textTransform: 'uppercase' })) } } } } } };
    const markup = designMarkup(penpotScene(shouted, 'b')!.nodes, { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot);

    expect(markup?.sheet?.css).toContain('text-transform: uppercase;');
  });

  it('never wraps a text that sizes itself to its content', () => {
    const wide = { data: { pages: ['p1'], pagesIndex: { p1: { id: 'p1', name: 'Page', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['b'] }, b: { id: 'b', type: 'frame', name: 'B', parentId: ROOT, x: 0, y: 0, width: 50, height: 20, shapes: ['t'] }, t: { id: 't', type: 'text', name: 'T', parentId: 'b', x: 0, y: 0, width: 50, height: 20, growType: 'auto-width', content: content(leaf('new event')) } } } } } };
    const markup = designMarkup(penpotScene(wide, 'b')!.nodes, { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot);

    expect(markup?.sheet?.css).toContain('white-space: nowrap;');
  });

  it('sizes a turned frame by where it lands, since its children are already placed there', () => {
    const turned = { data: { pages: ['p1'], pagesIndex: { p1: { id: 'p1', name: 'Page', objects: {
      [ROOT]: { id: ROOT, type: 'frame', shapes: ['b'] },
      b: { id: 'b', type: 'frame', name: 'B', parentId: ROOT, x: 0, y: 0, width: 100, height: 100, shapes: ['dots'] },
      dots: { id: 'dots', type: 'frame', name: 'Dots', parentId: 'b', x: 10, y: 20, width: 40, height: 20, rotation: 90, points: [{ x: 30, y: 10 }, { x: 30, y: 50 }, { x: 10, y: 50 }, { x: 10, y: 10 }], shapes: ['dot'] },
      dot: { id: 'dot', type: 'rect', name: 'Dot', parentId: 'dots', x: 10, y: 10, width: 5, height: 5, fills: [{ fillColor: '#111111', fillOpacity: 1 }] }
    } } } } };
    const css = designMarkup(penpotScene(turned, 'b')!.nodes, { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot)?.sheet?.css;

    expect(css).toContain('left: 10px;');
    expect(css).toContain('top: 10px;');
    expect(css).toContain('width: 20px;');
    expect(css).toContain('height: 40px;');
    expect(css).not.toContain('rotate(');
  });

  it('keeps the own style of each run inside one text', () => {
    const mixed = { data: { pages: ['p1'], pagesIndex: { p1: { id: 'p1', name: 'Page', objects: { [ROOT]: { id: ROOT, type: 'frame', shapes: ['b'] }, b: { id: 'b', type: 'frame', name: 'B', parentId: ROOT, x: 0, y: 0, width: 200, height: 20, shapes: ['t'] }, t: { id: 't', type: 'text', name: 'T', parentId: 'b', x: 0, y: 0, width: 200, height: 20, growType: 'auto-width', content: content(leaf('JEFF', { fontSize: '14' }), leaf('  57 minutes ago', { fontSize: '10', textTransform: 'none', fills: [{ fillColor: '#888888', fillOpacity: 1 }] })) } } } } } };
    const markup = designMarkup(penpotScene(mixed, 'b')!.nodes, { file: SVELTE, style: AddStyle.Plain }, DesignTool.Penpot);

    expect(markup?.sheet?.css).toContain('font-size: 14px;');
    expect(markup?.sheet?.css).toContain('font-size: 10px;');
    expect(markup?.sheet?.css).toContain('color: #888888;');
    expect(markup?.markup).toContain('57 minutes ago');
    expect(markup?.sheet?.css).toContain('padding-left: 5.6px;');
  });
});
