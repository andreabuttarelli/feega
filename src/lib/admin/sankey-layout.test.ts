import { describe, expect, it } from 'vitest';
import { layoutSankey } from './sankey-layout';

const SIZE = { width: 600, height: 300, nodeWidth: 20, gap: 10, minHeight: 2 };

const nodes = [
  { id: 'a', column: 0, count: 100 },
  { id: 'b', column: 1, count: 60 },
  { id: 'c', column: 1, count: 40 },
  { id: 'd', column: 2, count: 60 }
];

const links = [
  { source: 'a', target: 'b', value: 60 },
  { source: 'a', target: 'c', value: 40 },
  { source: 'b', target: 'd', value: 60 }
];

const layout = layoutSankey(nodes, links, SIZE);
const node = (id: string) => layout.nodes.find((entry) => entry.id === id)!;

describe('layoutSankey', () => {
  it('spreads columns from the left edge to the right edge', () => {
    expect(node('a').x).toBe(0);
    expect(node('d').x + node('d').width).toBe(SIZE.width);
    expect(node('b').x).toBeGreaterThan(node('a').x);
  });

  it('makes node height proportional to the count with one scale', () => {
    expect(node('b').height / node('c').height).toBeCloseTo(60 / 40);
    expect(node('a').height).toBeCloseTo(node('b').height + node('c').height);
  });

  it('fits every column inside the height, gaps included', () => {
    for (const entry of layout.nodes) {
      expect(entry.y).toBeGreaterThanOrEqual(0);
      expect(entry.y + entry.height).toBeLessThanOrEqual(SIZE.height + 0.001);
    }
  });

  it('keeps nodes of a column apart by the gap', () => {
    expect(node('c').y - (node('b').y + node('b').height)).toBeCloseTo(SIZE.gap);
  });

  it('draws links as thick as their value, leaving and entering inside the nodes', () => {
    for (const link of layout.links) {
      const from = node(link.source);
      const to = node(link.target);

      expect(link.thickness).toBeCloseTo((link.value * from.height) / nodes.find((entry) => entry.id === link.source)!.count);
      expect(link.sourceY).toBeGreaterThanOrEqual(from.y - 0.001);
      expect(link.sourceY + link.thickness).toBeLessThanOrEqual(from.y + from.height + 0.001);
      expect(link.targetY).toBeGreaterThanOrEqual(to.y - 0.001);
      expect(link.targetY + link.thickness).toBeLessThanOrEqual(to.y + to.height + 0.001);
    }
  });

  it('stacks the links of one node without overlap', () => {
    const [first, second] = layout.links.filter((link) => link.source === 'a').sort((x, y) => x.sourceY - y.sourceY);

    expect(second.sourceY).toBeCloseTo(first.sourceY + first.thickness);
  });

  it('gives each link a closed path', () => {
    for (const link of layout.links) {
      expect(link.path.startsWith('M')).toBe(true);
      expect(link.path.endsWith('Z')).toBe(true);
    }
  });

  it('keeps a tiny node visible with the minimum height', () => {
    const tiny = layoutSankey([{ id: 'a', column: 0, count: 1000 }, { id: 'b', column: 1, count: 1 }], [{ source: 'a', target: 'b', value: 1 }], SIZE);

    expect(tiny.nodes.find((entry) => entry.id === 'b')!.height).toBe(SIZE.minHeight);
  });

  it('lays out nothing for an empty graph', () => {
    expect(layoutSankey([], [], SIZE)).toEqual({ nodes: [], links: [] });
  });
});
