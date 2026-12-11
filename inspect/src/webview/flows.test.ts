import { describe, expect, it } from 'vitest';
import type { PageRoute } from '../host/page-route';
import { ARROW_HEAD, arrowsOf, edgesOf } from './flows';
import type { CanvasFrame } from './canvas-layout';
import { Size } from './sizes';

const page = (route: string, links?: string[], dynamic = false): PageRoute => ({ route, dynamic, ...(links ? { links } : {}) });

describe('edgesOf', () => {
  it('draws one edge per link to another page', () => {
    expect(edgesOf([page('/', ['/pricing', '/about']), page('/pricing'), page('/about')])).toEqual([
      { from: '/', to: '/pricing' },
      { from: '/', to: '/about' }
    ]);
  });

  it('drops links to unknown pages, to itself and repeats', () => {
    expect(edgesOf([page('/', ['/', '/nowhere', '/a', '/a']), page('/a')])).toEqual([{ from: '/', to: '/a' }]);
  });

  it('points a link into a dynamic page at its pattern', () => {
    expect(edgesOf([page('/blog', ['/blog/hello']), page('/blog/[slug]', undefined, true)])).toEqual([{ from: '/blog', to: '/blog/[slug]' }]);
  });

  it('prefers the page declared exactly over a pattern', () => {
    expect(edgesOf([page('/', ['/blog/new']), page('/blog/new'), page('/blog/[slug]', undefined, true)])).toEqual([{ from: '/', to: '/blog/new' }]);
  });

  it('has no edges when no page links anywhere', () => {
    expect(edgesOf([page('/'), page('/a')])).toEqual([]);
  });
});

const frame = (route: string, x: number, y: number, size = Size.Desktop): CanvasFrame => ({ key: `${route}::${size}`, route, size, dynamic: false, target: route, x, y, width: 1280, height: 800, pageHeight: 800 });

describe('arrowsOf', () => {
  it('runs from the right side of the source to the left side of a page to its right', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)], 1);

    expect(arrow.from).toEqual({ x: 1280, y: 400 });
    expect(arrow.to).toEqual({ x: 2000, y: 400 });
    expect(arrow.d.startsWith('M 1280 400 C')).toBe(true);
  });

  it('runs from the bottom to the top of a page below', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 0, 1600)], 1);

    expect(arrow.from).toEqual({ x: 640, y: 800 });
    expect(arrow.to).toEqual({ x: 640, y: 1600 });
  });

  it('uses the desktop card of each page', () => {
    const frames = [frame('/', 0, 0, Size.Phone), frame('/', 0, 0), frame('/a', 2000, 0)];

    expect(arrowsOf([{ from: '/', to: '/a' }], frames, 1)).toHaveLength(1);
  });

  it('skips an edge whose page has no card', () => {
    expect(arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0)], 1)).toEqual([]);
  });

  it('keeps the arrow head the same size on screen at any zoom', () => {
    const at = (scale: number) => arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)], scale)[0].head;
    const span = (head: string) => {
      const xs = head.match(/-?\d+(\.\d+)?/g)!.map(Number).filter((_, i) => i % 2 === 0);
      return Math.max(...xs) - Math.min(...xs);
    };

    expect(span(at(0.25))).toBeCloseTo(span(at(1)) * 4, 5);
    expect(span(at(1))).toBeCloseTo(ARROW_HEAD, 5);
  });
});
