import { describe, expect, it } from 'vitest';
import { ItemKind, clearSpot, nextSlot, nextToBox, parseLayout, serializeLayout, slug, type Layout } from './model';

const text = { id: 'text-1', kind: ItemKind.Text, x: 0, y: 0, w: 200, h: 100, author: null, source: 'text-1.txt' };
const doc = { id: 'doc-1', kind: ItemKind.Doc, x: 240, y: 0, w: 300, h: 400, author: 'Claude Code', source: 'doc-1.md' };

describe('layout file', () => {
  it('round-trips and keeps one item per line, so two edits do not conflict', () => {
    const layout: Layout = { title: 'Pricing', items: [text, doc] };
    const written = serializeLayout(layout);

    expect(parseLayout(written, 'x')).toEqual(layout);
    expect(written.split('\n').filter((line) => line.includes('"id"'))).toHaveLength(2);
  });

  it('keeps hidden and locked items hidden and locked', () => {
    const layout: Layout = { title: 'T', items: [{ ...text, hidden: true }, { ...doc, locked: true }] };

    expect(parseLayout(serializeLayout(layout), 'x')).toEqual(layout);
    expect(serializeLayout({ title: 'T', items: [text] })).not.toContain('hidden');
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

describe('clearSpot', () => {
  it('keeps a free spot and moves a covered one past what covers it', () => {
    expect(clearSpot([text, doc], { x: 600, y: 0 }, { w: 100, h: 100 })).toEqual({ x: 600, y: 0 });
    expect(clearSpot([text, doc], { x: 100, y: 50 }, { w: 100, h: 100 })).toEqual({ x: 580, y: 50 });
  });
});

describe('nextToBox', () => {
  it('lands to the right of the neighbours, top aligned, clear of everything', () => {
    expect(nextToBox([text, doc], [text, doc], { w: 100, h: 100 })).toEqual({ x: 580, y: 0 });
    expect(nextToBox([text], [text, doc], { w: 100, h: 100 })).toEqual({ x: 580, y: 0 });
  });
});
