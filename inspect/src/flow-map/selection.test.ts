import { describe, expect, it } from 'vitest';
import { Pick, litBy, type Link } from './selection';

const links: Link[] = [
  { id: 'a1', from: 'a', to: 'b' },
  { id: 'a2', from: 'a', to: 'c' },
  { id: 'b1', from: 'b', to: 'c' },
  { id: 'c1', from: 'c', to: 'a' },
  { id: 'd1', from: 'd', to: 'b' }
];

describe('litBy', () => {
  it('lights nothing special when nothing is selected', () => {
    expect(litBy({ kind: Pick.None }, links)).toBeNull();
  });

  it('a page lights only the lines that start in it, and the pages they reach', () => {
    const lit = litBy({ kind: Pick.Page, id: 'a' }, links)!;

    expect([...lit.lines].sort()).toEqual(['a1', 'a2']);
    expect([...lit.pages].sort()).toEqual(['a', 'b', 'c']);
  });

  it('lines that arrive at the page stay dim', () => {
    const lit = litBy({ kind: Pick.Page, id: 'b' }, links)!;

    expect(lit.lines.has('a1')).toBe(false);
    expect(lit.lines.has('d1')).toBe(false);
    expect([...lit.lines]).toEqual(['b1']);
  });

  it('a link of a page to itself lights no line', () => {
    const lit = litBy({ kind: Pick.Page, id: 'a' }, [...links, { id: 'self', from: 'a', to: 'a' }])!;

    expect(lit.lines.has('self')).toBe(false);
  });

  it('lines that only touch other pages stay dim', () => {
    const lit = litBy({ kind: Pick.Page, id: 'a' }, links)!;

    expect(lit.lines.has('b1')).toBe(false);
    expect(lit.pages.has('d')).toBe(false);
  });

  it('one line lights only itself and its two pages', () => {
    const lit = litBy({ kind: Pick.Line, id: 'b1' }, links)!;

    expect([...lit.lines]).toEqual(['b1']);
    expect([...lit.pages].sort()).toEqual(['b', 'c']);
  });

  it('a way in lights its whole path', () => {
    const lit = litBy({ kind: Pick.Entry, id: 'a' }, links)!;

    expect([...lit.pages].sort()).toEqual(['a', 'b', 'c']);
    expect(lit.lines.has('b1')).toBe(true);
    expect(lit.lines.has('d1')).toBe(false);
  });
});
