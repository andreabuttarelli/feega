import { describe, expect, it } from 'vitest';
import type { BoardRef } from '../transport/types';
import { Chip, MAX_FILES, attachOf, itemsNote, labelOf, routeOf, withChip, type Context } from './context';

const board: BoardRef = {
  id: 'pricing',
  title: 'Pricing',
  items: [
    { id: 'i1', kind: 'text', name: 'Headline', content: 'Cut the clicks', x: 0, y: 0, w: 200, h: 40 },
    { id: 'i2', kind: 'image', content: '', x: 0, y: 60, w: 100, h: 100 }
  ]
};

describe('what rides with a message', () => {
  it('sends nothing for no chips', () => {
    expect(attachOf([])).toEqual({ context: null, files: [] });
  });

  it('names the page', () => {
    expect(attachOf([{ kind: Chip.Page, title: 'Pricing', route: '/pricing' }]).context).toBe('Page: Pricing (/pricing)');
  });

  it('writes a board the way the desktop does', () => {
    expect(attachOf([{ kind: Chip.Board, board, items: [] }]).context).toBe('Board: Pricing (pricing)\nselected: none (2 items on the board)');
    expect(attachOf([{ kind: Chip.Board, board, items: [board.items[0]] }]).context).toBe('Board: Pricing (pricing)\nselected:\n- i1 (text) "Headline" at 0,0 size 200x40');
  });

  it('attaches project files by path', () => {
    expect(attachOf([{ kind: Chip.File, path: 'src/Hero.tsx' }])).toEqual({ context: null, files: [{ name: 'Hero.tsx', path: 'src/Hero.tsx' }] });
  });
});

describe('withChip', () => {
  it('keeps one page and one board, and replaces them', () => {
    const first: Context = { kind: Chip.Page, title: 'A', route: '/a' };
    const second: Context = { kind: Chip.Page, title: 'B', route: '/b' };

    expect(withChip([first], second)).toEqual([second]);
  });

  it('does not add the same file twice', () => {
    const file: Context = { kind: Chip.File, path: 'a.ts' };

    expect(withChip([file], { kind: Chip.File, path: 'a.ts' })).toHaveLength(1);
  });

  it('stops at ten files', () => {
    const full = Array.from({ length: MAX_FILES }, (_, n): Context => ({ kind: Chip.File, path: `f${n}` }));

    expect(withChip(full, { kind: Chip.File, path: 'more' })).toHaveLength(MAX_FILES);
  });
});

describe('routeOf', () => {
  it('keeps the path of an address', () => {
    expect(routeOf('http://192.168.1.4:3000/pricing?x=1#top')).toBe('/pricing');
    expect(routeOf('http://localhost:5173')).toBe('/');
    expect(routeOf('nonsense')).toBe('/');
  });
});

describe('labelOf', () => {
  it('shortens to what a chip can hold', () => {
    expect(labelOf({ kind: Chip.File, path: 'src/Hero.tsx' })).toBe('Hero.tsx');
    expect(labelOf({ kind: Chip.Board, board, items: [board.items[0]] })).toBe('Pricing, Headline');
    expect(labelOf({ kind: Chip.Board, board, items: board.items })).toBe('Pricing, 2 items');
  });
});

describe('itemsNote', () => {
  it('says 1 item for a board with one item', () => {
    expect(itemsNote(1)).toBe('1 item');
    expect(itemsNote(2)).toBe('2 items');
  });
});
