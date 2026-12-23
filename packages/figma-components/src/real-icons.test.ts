import { describe, expect, it } from 'vitest';
import { Styling } from './emit-style';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, solid } from './fixtures';
import { Framework, planImport } from './import-plan';
import { Routing } from './page-files';
import { ScreenMode } from './page-plan';

const BLUE = '#2563eb';
const RED = '#dc2626';

const fileWith = (...children: FigmaNode[]): FigmaFile => ({
  document: {
    id: '0:0',
    name: 'Document',
    type: 'DOCUMENT',
    children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [{ ...frame('1:0', 'Home', { absoluteBoundingBox: { x: 0, y: 0, width: 800, height: 600 } }), children }] }]
  }
});

const pageOf = (...children: FigmaNode[]) => {
  const { files } = planImport({ file: fileWith(...children), images: {}, tokens: [], existing: [], links: {}, framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/lib/components', pages: { picks: [{ id: 'screen-home', mode: ScreenMode.Page }], routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [] } });

  return files.find((one) => /home\/\+page\.svelte$/.test(one.path))?.content ?? '';
};

const at = (x: number, y: number): number[][] => [[1, 0, x], [0, 1, y]];

const shape = (id: string, type: string, path: string, extra: Partial<FigmaNode> = {}): FigmaNode => ({ id, name: 'Vector', type, fillGeometry: [{ path, windingRule: 'NONZERO' }], fills: [solid(BLUE)], size: { x: 10, y: 10 }, relativeTransform: at(0, 0), ...extra });

const group = (id: string, type: string, children: FigmaNode[], extra: Partial<FigmaNode> = {}): FigmaNode => ({ id, name: 'Icon', type, size: { x: 24, y: 24 }, relativeTransform: at(100, 100), absoluteBoundingBox: { x: 100, y: 100, width: 24, height: 24 }, children, ...extra });

const count = (text: string, part: string) => text.split(part).length - 1;

describe('a subtree of vectors is one drawing', () => {
  it('a group of two vectors becomes one svg, each child placed by its own transform', () => {
    const page = pageOf(group('2:1', 'GROUP', [shape('2:2', 'VECTOR', 'M0 0L10 0L10 10Z'), shape('2:3', 'VECTOR', 'M0 0L10 0L10 10Z', { relativeTransform: at(12, 14), fills: [solid(RED)] })]));

    expect(count(page, '<svg')).toBe(1);
    expect(count(page, '<path')).toBe(2);
    expect(page).toContain(`fill="${RED}"`);
    expect(page).toContain('transform="matrix(1 0 0 1 12 14)"');
  });

  it('transforms of nested groups compose', () => {
    const inner = group('2:4', 'GROUP', [shape('2:5', 'VECTOR', 'M0 0L4 0L4 4Z')], { relativeTransform: at(5, 6) });
    const page = pageOf(group('2:1', 'GROUP', [inner]));

    expect(page).toContain('transform="matrix(1 0 0 1 5 6)"');
  });

  it('an icon frame with no look of its own is one drawing, a styled frame is not', () => {
    const icon = pageOf(group('2:1', 'FRAME', [shape('2:2', 'VECTOR', 'M0 0L10 0L10 10Z')]));
    const card = pageOf(group('2:1', 'FRAME', [shape('2:2', 'VECTOR', 'M0 0L10 0L10 10Z')], { fills: [solid(RED)] }));

    expect(icon).toContain('<svg');
    expect(card).toContain('background');
  });

  it('a group holding text stays a box', () => {
    const label: FigmaNode = { id: '2:6', name: 'Label', type: 'TEXT', characters: 'Hi', style: { fontFamily: 'Inter', fontSize: 14 }, fills: [solid(BLUE)] };
    const page = pageOf(group('2:1', 'GROUP', [shape('2:2', 'VECTOR', 'M0 0L10 0L10 10Z'), label]));

    expect(page).toContain('Hi');
    expect(count(page, '<svg')).toBe(1);
    expect(page).not.toMatch(/<svg[^>]*>[^]*Hi[^]*<\/svg>/);
  });

  it('a hidden child is not drawn', () => {
    const page = pageOf(group('2:1', 'GROUP', [shape('2:2', 'VECTOR', 'M0 0L10 0L10 10Z'), shape('2:3', 'VECTOR', 'M1 1L9 1L9 9Z', { visible: false })]));

    expect(count(page, '<path')).toBe(1);
  });
});

describe('a line has no thickness of its own', () => {
  it('keeps zero as a hairline, so turning it about its centre does not shift it', () => {
    const line = shape('2:2', 'VECTOR', 'M0 -1L80 -1L80 1L0 1Z', { size: { x: 80, y: 0 }, absoluteBoundingBox: { x: 10, y: 10, width: 80, height: 0 } });
    const page = pageOf(line);

    expect(page).toContain('height="0.1"');
    expect(page).not.toContain('height="24"');
  });
});

describe('a path drawn along its centre line', () => {
  it('is stroked with the weight and the round ends it asks for', () => {
    const check = shape('2:2', 'VECTOR', 'M0 0L10 5L20 0', { fills: [], fillGeometry: [], strokeGeometry: [{ path: 'M0 0L10 5L20 0' }], strokeCenterline: true, strokes: [solid(RED)], strokeWeight: 2, strokeCap: 'ROUND' });
    const page = pageOf(check);

    expect(page).toContain('fill="none"');
    expect(page).toContain(`stroke="${RED}"`);
    expect(page).toContain('stroke-width="2"');
    expect(page).toContain('stroke-linecap="round"');
  });
});

describe('a translucent paint', () => {
  it('keeps its colour and becomes an opacity, for fills and strokes alike', () => {
    const ring = shape('2:2', 'ELLIPSE', 'M5 0A5 5 0 1 1 0 5Z', { fills: [solid('#ffffff', 0.9)], strokes: [solid(RED, 0.5)], strokeGeometry: [{ path: 'M5 -1A6 6 0 1 1 -1 5Z' }] });
    const page = pageOf(ring);

    expect(page).toContain('fill="#ffffff"');
    expect(page).toContain('opacity="0.9"');
    expect(page).toContain(`fill="${RED}"`);
    expect(page).toContain('opacity="0.5"');
    expect(page).not.toContain('currentColor');
  });
});

describe('a shape with a fill and a stroke', () => {
  it('draws both', () => {
    const ring = shape('2:2', 'ELLIPSE', 'M5 0A5 5 0 1 1 0 5Z', { strokes: [solid(RED)], strokeGeometry: [{ path: 'M5 -1A6 6 0 1 1 -1 5Z' }] });
    const page = pageOf(ring);

    expect(count(page, '<path')).toBe(2);
    expect(page).toContain(`fill="${BLUE}"`);
    expect(page).toContain(`fill="${RED}"`);
  });

  it('keeps an inside stroke inside the shape, since Figma sends it twice as wide and centred on the edge', () => {
    const inside = shape('2:2', 'ELLIPSE', 'M5 0A5 5 0 1 1 0 5Z', { strokes: [solid(RED)], strokeAlign: 'INSIDE', strokeGeometry: [{ path: 'M5 -1A6 6 0 1 1 -1 5Z' }] });
    const page = pageOf(inside);

    expect(page).toContain('<clipPath');
    expect(page).toContain('<path d="M5 0A5 5 0 1 1 0 5Z" />');
  });

  it('leaves a centred stroke whole', () => {
    const centred = shape('2:2', 'ELLIPSE', 'M5 0A5 5 0 1 1 0 5Z', { strokes: [solid(RED)], strokeAlign: 'CENTER', strokeGeometry: [{ path: 'M5 -1A6 6 0 1 1 -1 5Z' }] });

    expect(pageOf(centred)).not.toContain('<clipPath');
  });

  it('a boolean operation is the single path Figma computed', () => {
    const merged = group('2:1', 'BOOLEAN_OPERATION', [shape('2:2', 'ELLIPSE', 'M0 0L5 0L5 5Z'), shape('2:3', 'ELLIPSE', 'M3 3L8 3L8 8Z')], { fillGeometry: [{ path: 'M0 0L8 0L8 8Z', windingRule: 'EVENODD' }], fills: [solid(RED)] });
    const page = pageOf(merged);

    expect(count(page, '<path')).toBe(1);
    expect(page).toContain('fill-rule="evenodd"');
  });
});

describe('a mask', () => {
  it('clips the siblings drawn after it, and is not drawn itself', () => {
    const page = pageOf(group('2:1', 'GROUP', [shape('2:2', 'VECTOR', 'M0 0L6 0L6 6Z', { isMask: true }), shape('2:3', 'VECTOR', 'M0 0L10 0L10 10Z')]));

    expect(page).toContain('<clipPath');
    expect(page).toMatch(/clip-path="url\(#[a-z0-9-]+\)"/);
    expect(count(page, '<path')).toBe(2);
  });
});
