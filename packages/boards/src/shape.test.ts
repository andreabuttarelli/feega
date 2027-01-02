import { describe, expect, it } from 'vitest';
import { FILLS, FillId, MAX_SHAPE_CELL, MAX_SHAPE_COLS, MAX_SHAPE_ROWS, MAX_SHAPE_TEXT, MAX_SHAPE_TITLE, SHAPES, ShapeId, blankShape, parseShape, sectionContents, serializeShape } from './shape';

describe('shapes', () => {
  it('has every shape in order with a path, a default size and a text box', () => {
    expect(Object.keys(SHAPES)).toEqual(['rect', 'ellipse', 'pill', 'diamond', 'hexagon', 'parallelogram', 'cylinder', 'tube', 'document', 'cloud', 'person', 'section', 'table']);
    for (const spec of Object.values(SHAPES)) {
      const { w, h } = spec.defaultSize;
      expect(spec.label.length).toBeGreaterThan(0);
      expect(w).toBeGreaterThan(0);
      expect(h).toBeGreaterThan(0);
      const d = spec.path(w, h);
      expect(d.startsWith('M')).toBe(true);
      expect(d.length).toBeGreaterThan(10);
      const box = spec.textBox(w, h);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.w).toBeGreaterThan(0);
      expect(box.h).toBeGreaterThan(0);
      expect(box.x + box.w).toBeLessThanOrEqual(w + 0.01);
      expect(box.y + box.h).toBeLessThanOrEqual(h + 0.01);
    }
  });

  it('places the title of a section above its rounded outline', () => {
    const spec = SHAPES[ShapeId.Section];
    const box = spec.textBox(400, 300);
    const d = spec.path(400, 300);
    const top = Number(/^M[\d.]+ ([\d.]+)/.exec(d)?.[1]);

    expect(box.y).toBe(0);
    expect(box.h).toBeLessThan(60);
    expect(top).toBeGreaterThanOrEqual(box.h);
    expect(d.endsWith('Z')).toBe(true);
  });

  it('lists the fill palette', () => {
    expect(Object.keys(FILLS)).toEqual(['grey', 'orange', 'yellow', 'green', 'blue', 'purple', 'none']);
    expect(FILLS[FillId.None].fill).toBe('none');
    for (const fill of Object.values(FILLS)) {
      expect(fill.fill.length).toBeGreaterThan(0);
      expect(fill.stroke.length).toBeGreaterThan(0);
    }
  });

  it('parses valid content and serializes it back', () => {
    const shape = { shape: ShapeId.Rect, title: 'Box', text: 'Hello', fill: FillId.Blue };
    const text = serializeShape(shape);

    expect(parseShape(text)).toEqual(shape);
    expect(parseShape(serializeShape(blankShape(ShapeId.Table)))).toEqual(blankShape(ShapeId.Table));
  });

  it('caps long text, rows and cells', () => {
    const rows = Array.from({ length: MAX_SHAPE_ROWS + 5 }, () => Array.from({ length: MAX_SHAPE_COLS + 3 }, () => 'x'.repeat(MAX_SHAPE_CELL + 10)));
    const parsed = parseShape(JSON.stringify({ shape: 'table', title: 't'.repeat(MAX_SHAPE_TITLE + 10), text: 'b'.repeat(MAX_SHAPE_TEXT + 10), fill: 'grey', rows }));

    expect(parsed!.title).toHaveLength(MAX_SHAPE_TITLE);
    expect(parsed!.text).toHaveLength(MAX_SHAPE_TEXT);
    expect(parsed!.rows).toHaveLength(MAX_SHAPE_ROWS);
    expect(parsed!.rows![0]).toHaveLength(MAX_SHAPE_COLS);
    expect(parsed!.rows![0][0]).toHaveLength(MAX_SHAPE_CELL);
  });

  it('rejects bad content', () => {
    expect(parseShape('not json')).toBeNull();
    expect(parseShape(JSON.stringify({ shape: 'blob', title: '', text: '', fill: 'grey' }))).toBeNull();
    expect(parseShape(JSON.stringify({ shape: 'rect', title: '', text: '', fill: 'pink' }))).toBeNull();
    expect(parseShape(JSON.stringify({ shape: 'rect', title: 4, text: '', fill: 'grey' }))).toBeNull();
    expect(parseShape(JSON.stringify({ shape: 'table', title: '', text: '', fill: 'grey', rows: 'nope' }))).toBeNull();
    expect(parseShape(JSON.stringify({ shape: 'table', title: '', text: '', fill: 'grey', rows: [[1]] }))).toBeNull();
  });

  it('returns the ids of items fully inside a section, without the section itself', () => {
    const items = [
      { id: 'sec', x: 0, y: 0, w: 400, h: 300 },
      { id: 'inside', x: 40, y: 40, w: 100, h: 50 },
      { id: 'straddle', x: 350, y: 40, w: 100, h: 50 },
      { id: 'outside', x: 500, y: 500, w: 50, h: 50 },
      { id: 'edge', x: 300, y: 250, w: 100, h: 50 }
    ];

    expect(sectionContents(items, 'sec')).toEqual(['inside', 'edge']);
    expect(sectionContents(items, 'missing')).toEqual([]);
  });
});
