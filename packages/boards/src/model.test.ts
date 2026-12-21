import { describe, expect, it } from 'vitest';
import { ItemKind, nextSlot, parseLayout, serializeLayout, slug, type Layout } from './model';

const text = { id: 'text-1', kind: ItemKind.Text, x: 0, y: 0, w: 200, h: 100, author: null, source: 'text-1.txt' };
const doc = { id: 'doc-1', kind: ItemKind.Doc, x: 240, y: 0, w: 300, h: 400, author: 'Claude Code', source: 'doc-1.md' };

describe('layout file', () => {
  it('round-trips and keeps one item per line, so two edits do not conflict', () => {
    const layout: Layout = { title: 'Pricing', items: [text, doc] };
    const written = serializeLayout(layout);

    expect(parseLayout(written, 'x')).toEqual(layout);
    expect(written.split('\n').filter((line) => line.includes('"id"'))).toHaveLength(2);
  });

  it('survives a broken file with an empty board', () => {
    expect(parseLayout('{ nope', 'Fallback')).toEqual({ title: 'Fallback', items: [] });
  });

  it('drops items that could escape the board folder or repeat an id', () => {
    const raw = JSON.stringify({ title: 'T', items: [{ ...text, source: '../../etc/passwd' }, { ...text, id: '../x' }, text, text, { ...doc, kind: 'frame9' }, { ...doc, w: 0 }] });

    expect(parseLayout(raw, 'x').items).toEqual([text]);
  });
});

describe('slug', () => {
  it('avoids taken ids', () => {
    expect(slug('Pricing redesign!', () => false)).toBe('pricing-redesign');
    expect(slug('Pricing', (id) => id === 'pricing')).toBe('pricing-2');
    expect(slug('???', () => false)).toBe('board');
  });
});

describe('nextSlot', () => {
  it('starts at the origin and then stacks under the content', () => {
    expect(nextSlot([])).toEqual({ x: 0, y: 0 });
    expect(nextSlot([text, doc])).toEqual({ x: 0, y: 440 });
  });
});
