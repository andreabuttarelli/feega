import { describe, expect, it } from 'vitest';
import type { VariantRow } from '../host/page-variants';
import { BAND_GAP, bandOf } from './variant-band';

const variant = (id: string, routes: string[]): VariantRow => ({ id, name: `Variant ${id}`, routes, files: 0, url: `http://p/${id}/`, shared: false });

const pages = [
  { route: '/', target: '/' },
  { route: '/blog/[slug]', target: null },
  { route: '/about', target: '/about' }
];

const urlOf = (target: string, base: string) => `${base}${target.replace(/^\//, '')}`;

describe('the design variants band of the canvas', () => {
  it('is empty when no page has a variant', () => {
    expect(bandOf(pages, [], 'http://base/', urlOf, { x: 0, y: 0 }).cards).toEqual([]);
  });

  it('puts the base first and its variants beside it, each with its own address', () => {
    const { cards } = bandOf(pages, [variant('a', ['/']), variant('b', ['/'])], 'http://base/', urlOf, { x: 100, y: 500 });

    expect(cards.map((c) => [c.id, c.label, c.url])).toEqual([
      [null, 'Base', 'http://base/'],
      ['a', 'Variant a', 'http://p/a/'],
      ['b', 'Variant b', 'http://p/b/']
    ]);
    expect(cards[1].x).toBe(cards[0].x + cards[0].width + BAND_GAP);
    expect(new Set(cards.map((c) => c.y)).size).toBe(1);
  });

  it('gives each page with variants its own row, below the other', () => {
    const { cards } = bandOf(pages, [variant('a', ['/']), variant('c', ['/about'])], 'http://base/', urlOf, { x: 0, y: 0 });
    const bases = cards.filter((c) => c.id === null);

    expect(bases.map((c) => c.route)).toEqual(['/', '/about']);
    expect(bases[1].y).toBeGreaterThan(bases[0].y + bases[0].height);
  });

  it('skips a variant whose page cannot be opened without a value', () => {
    expect(bandOf(pages, [variant('a', ['/blog/[slug]'])], 'http://base/', urlOf, { x: 0, y: 0 }).cards).toEqual([]);
  });

  it('reports bounds that cover every card', () => {
    const { cards, bounds } = bandOf(pages, [variant('a', ['/'])], 'http://base/', urlOf, { x: 10, y: 20 });

    expect(bounds.x).toBe(10);
    expect(bounds.width).toBeGreaterThanOrEqual(cards.at(-1)!.x + cards.at(-1)!.width - 10);
    expect(bounds.height).toBeGreaterThanOrEqual(cards[0].height);
  });
});
