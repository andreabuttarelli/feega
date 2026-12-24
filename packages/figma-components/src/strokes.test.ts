import { describe, expect, it } from 'vitest';
import type { FigmaFile, FigmaNode } from './figma-file';
import { frame, solid, text } from './fixtures';
import { literalOf } from './page-tree';
import { readFrame } from './read';
import { NodeKind, type BoxNode, type DesignNode } from './tree';

const BLACK = solid('#000000');
const RED = solid('#ff0000');

const fileOf = (...nodes: FigmaNode[]): FigmaFile => ({ document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: nodes }] } });

const rootOf = (node: FigmaNode): BoxNode => readFrame(fileOf(node), node).root;

const stroked = (extra: Partial<FigmaNode>): FigmaNode => frame('1:1', 'Box', { strokes: [BLACK], strokeWeight: 1, strokeAlign: 'INSIDE', absoluteBoundingBox: { x: 0, y: 0, width: 100, height: 40 }, ...extra });

const shadow = (extra: Partial<FigmaNode>) => literalOf(rootOf(stroked(extra)).decls, 'box-shadow');

const NO_SIDES = { top: 0, right: 0, bottom: 0, left: 0 };

describe('a stroke on a frame', () => {
  it('paints all four sides inside when the weight is uniform', () => {
    expect(shadow({})).toBe('inset 0 0 0 1px #000000');
  });

  it('paints all four sides outside', () => {
    expect(shadow({ strokeAlign: 'OUTSIDE' })).toBe('0 0 0 1px #000000');
  });

  it('is half inside and half outside when centred', () => {
    expect(shadow({ strokeAlign: 'CENTER', strokeWeight: 2 })).toBe('inset 0 0 0 1px #000000, 0 0 0 1px #000000');
  });

  it('paints only the bottom side when only the bottom has a weight', () => {
    expect(shadow({ individualStrokeWeights: { ...NO_SIDES, bottom: 1 } })).toBe('inset 0 -1px 0 0 #000000');
  });

  it('paints each side that has a weight, with its own thickness', () => {
    expect(shadow({ individualStrokeWeights: { top: 2, right: 0, bottom: 0, left: 3 } })).toBe('inset 0 2px 0 0 #000000, inset 3px 0 0 0 #000000');
  });

  it('puts a one sided outside stroke past the edge', () => {
    expect(shadow({ strokeAlign: 'OUTSIDE', individualStrokeWeights: { ...NO_SIDES, top: 1 } })).toBe('0 -1px 0 0 #000000');
  });

  it('keeps the colour and opacity of the paint', () => {
    expect(shadow({ strokes: [{ ...BLACK, opacity: 0.34 }], individualStrokeWeights: { ...NO_SIDES, top: 0.5 } })).toBe('inset 0 0.5px 0 0 rgba(0, 0, 0, 0.34)');
  });

  it('draws a second stroke over the first', () => {
    expect(shadow({ strokes: [BLACK, RED] })).toBe('inset 0 0 0 1px #ff0000, inset 0 0 0 1px #000000');
  });

  it('skips a hidden stroke', () => {
    expect(shadow({ strokes: [{ ...RED, visible: false }, BLACK] })).toBe('inset 0 0 0 1px #000000');
  });

  it('paints a dashed stroke as a dashed outline inside the box', () => {
    const decls = rootOf(stroked({ strokeDashes: [10, 5] })).decls;

    expect(literalOf(decls, 'outline')).toBe('1px dashed #000000');
    expect(literalOf(decls, 'outline-offset')).toBe('-1px');
    expect(literalOf(decls, 'box-shadow')).toBeUndefined();
  });

  it('paints dots as a dotted outline', () => {
    expect(literalOf(rootOf(stroked({ strokeWeight: 2, strokeDashes: [2, 4] })).decls, 'outline')).toBe('2px dotted #000000');
  });

  it('keeps the shape of independent corners', () => {
    expect(literalOf(rootOf(stroked({ rectangleCornerRadii: [4, 8, 0, 2] })).decls, 'border-radius')).toBe('4px 8px 0px 2px');
  });
});

const inkOf = (node: FigmaNode): DesignNode => rootOf(frame('1:1', 'Holder', { children: [node] })).children[0]!;

describe('a stroke on text', () => {
  const word = (extra: Partial<FigmaNode>) => text('2:1', 'Hi', { strokes: [RED], strokeWeight: 1, strokeAlign: 'CENTER', ...extra });

  it('draws the outline of the letters', () => {
    const node = inkOf(word({}));

    expect(node.kind).toBe(NodeKind.Text);
    expect(literalOf((node as { decls: [string, { literal: string }][] }).decls, '-webkit-text-stroke')).toBe('1px #ff0000');
  });

  it('keeps the letters whole when the stroke is outside', () => {
    const decls = (inkOf(word({ strokeAlign: 'OUTSIDE' })) as { decls: [string, { literal: string }][] }).decls;

    expect(literalOf(decls, '-webkit-text-stroke')).toBe('2px #ff0000');
    expect(literalOf(decls, 'paint-order')).toBe('stroke fill');
  });

  it('draws nothing for a text without a stroke', () => {
    expect(literalOf((inkOf(text('2:1', 'Hi')) as { decls: [string, { literal: string }][] }).decls, '-webkit-text-stroke')).toBeUndefined();
  });
});

describe('a stroke on an instance', () => {
  const master = (strokes: FigmaNode['strokes']): FigmaNode => frame('9:1', 'Card', { type: 'COMPONENT', strokes, strokeWeight: 1, strokeAlign: 'INSIDE', absoluteBoundingBox: { x: 0, y: 0, width: 50, height: 20 } });
  const copy = (strokes: FigmaNode['strokes']): FigmaNode => frame('1:2', 'Card', { type: 'INSTANCE', componentId: '9:1', strokes, strokeWeight: 1, strokeAlign: 'INSIDE', absoluteBoundingBox: { x: 0, y: 0, width: 50, height: 20 } });
  const parentOf = (strokes: FigmaNode['strokes']) => {
    const holder = frame('1:1', 'Holder', { children: [copy(strokes)] });
    const file = { ...fileOf(holder, master([BLACK])), components: { '9:1': { name: 'Card' } } };

    return readFrame(file, holder).root.children[0]!;
  };

  it('stays a reference to its component when the stroke is the component stroke', () => {
    expect(parentOf([BLACK]).kind).toBe(NodeKind.Instance);
  });

  it('paints its own stroke when it differs from the component', () => {
    const node = parentOf([RED]) as BoxNode;

    expect(node.kind).toBe(NodeKind.Box);
    expect(literalOf(node.decls, 'box-shadow')).toBe('inset 0 0 0 1px #ff0000');
  });
});
