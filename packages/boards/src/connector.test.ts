import { describe, expect, it } from 'vitest';
import { MAX_CONNECTOR_LABEL, Route, Side, blankConnector, connectorPath, endPoint, nearestSide, parseConnector, serializeConnector, type ConnectorContent } from './connector';
import type { Box } from './model';

const sideBySide: Record<string, Box> = { a: { x: 0, y: 0, w: 100, h: 60 }, b: { x: 300, y: 160, w: 100, h: 60 } };
const stacked: Record<string, Box> = { a: { x: 0, y: 0, w: 100, h: 60 }, c: { x: 140, y: 300, w: 100, h: 60 } };

const connector = (over: Partial<ConnectorContent> = {}): ConnectorContent => ({
  from: { item: 'a', side: Side.E, x: 0, y: 0 },
  to: { item: 'b', side: Side.W, x: 0, y: 0 },
  route: Route.Elbow,
  label: '',
  startArrow: false,
  endArrow: true,
  ...over
});

describe('connector content', () => {
  it('parses and serializes a blank connector', () => {
    const blank = blankConnector();

    expect(parseConnector(serializeConnector(blank))).toEqual(blank);
  });

  it('takes defaults for a connector that names only item ids', () => {
    const parsed = parseConnector(JSON.stringify({ from: { item: 'a', side: 'e' }, to: { item: 'b', side: 'w' } }));

    expect(parsed).toMatchObject({ from: { item: 'a', side: Side.E, x: 0, y: 0 }, to: { item: 'b', side: Side.W, x: 0, y: 0 }, route: Route.Elbow, label: '', startArrow: false, endArrow: false });
  });

  it('truncates a long label', () => {
    const parsed = parseConnector(JSON.stringify({ from: { x: 0, y: 0 }, to: { x: 10, y: 0 }, label: 'l'.repeat(MAX_CONNECTOR_LABEL + 20) }));

    expect(parsed!.label).toHaveLength(MAX_CONNECTOR_LABEL);
  });

  it('rejects bad content', () => {
    expect(parseConnector('not json')).toBeNull();
    expect(parseConnector(JSON.stringify({ route: 'elbow' }))).toBeNull();
    expect(parseConnector(JSON.stringify({ from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, route: 'curvy' }))).toBeNull();
    expect(parseConnector(JSON.stringify({ from: { item: 'a', side: 'q', x: 0, y: 0 }, to: { x: 0, y: 0 } }))).toBeNull();
    expect(parseConnector(JSON.stringify({ from: { item: 5, x: 0, y: 0 }, to: { x: 0, y: 0 } }))).toBeNull();
    expect(parseConnector(JSON.stringify({ from: { x: 'left', y: 0 }, to: { x: 0, y: 0 } }))).toBeNull();
  });
});

describe('connector geometry', () => {
  const box = { x: 0, y: 0, w: 100, h: 60 };

  it('chooses the nearest side of a box', () => {
    expect(nearestSide(box, { x: 50, y: -20 })).toBe(Side.N);
    expect(nearestSide(box, { x: 200, y: 30 })).toBe(Side.E);
    expect(nearestSide(box, { x: 50, y: 200 })).toBe(Side.S);
    expect(nearestSide(box, { x: -50, y: 30 })).toBe(Side.W);
  });

  it('follows an attached item when it moves', () => {
    expect(endPoint({ item: 'a', side: Side.E, x: 0, y: 0 }, { a: box })).toEqual({ x: 100, y: 30 });
    expect(endPoint({ item: 'a', side: Side.E, x: 0, y: 0 }, { a: { ...box, x: 200 } })).toEqual({ x: 300, y: 30 });
  });

  it('falls back to the stored point when the item is missing', () => {
    expect(endPoint({ item: 'ghost', side: Side.E, x: 42, y: 7 }, { a: box })).toEqual({ x: 42, y: 7 });
    expect(endPoint({ item: null, side: null, x: 42, y: 7 }, { a: box })).toEqual({ x: 42, y: 7 });
  });

  it('chooses the side facing the other end when side is null', () => {
    const facing: Record<string, Box> = { a: { x: 0, y: 0, w: 100, h: 60 }, b: { x: 300, y: 0, w: 100, h: 60 } };
    const { d } = connectorPath(connector({ from: { item: 'a', side: null, x: 0, y: 0 }, to: { item: 'b', side: null, x: 0, y: 0 } }), facing);

    expect(d.startsWith('M100 30')).toBe(true);
    expect(d.endsWith('L300 30')).toBe(true);
  });

  it('draws a rounded elbow between side by side boxes', () => {
    const { d, box: bounds, labelAt } = connectorPath(connector(), sideBySide);

    expect(d.startsWith('M100 30')).toBe(true);
    expect(d.endsWith('L300 190')).toBe(true);
    expect(d).toContain('Q');
    expect(bounds).toEqual({ x: 100, y: 30, w: 200, h: 160 });
    expect(labelAt.x).toBe(200);
    expect(labelAt.y).toBeGreaterThan(30);
    expect(labelAt.y).toBeLessThan(190);
  });

  it('draws a rounded elbow between stacked boxes', () => {
    const content = connector({ from: { item: 'a', side: Side.S, x: 0, y: 0 }, to: { item: 'c', side: Side.N, x: 0, y: 0 } });
    const { d, box: bounds } = connectorPath(content, stacked);

    expect(d.startsWith('M50 60')).toBe(true);
    expect(d.endsWith('L190 300')).toBe(true);
    expect(d).toContain('Q');
    expect(bounds).toEqual({ x: 50, y: 60, w: 140, h: 240 });
  });

  it('draws a straight line for a straight route', () => {
    const { d, box: bounds, labelAt } = connectorPath(connector({ route: Route.Straight }), { a: box, b: { x: 300, y: 0, w: 100, h: 60 } });

    expect(d).toBe('M100 30 L300 30');
    expect(bounds).toEqual({ x: 100, y: 30, w: 200, h: 0 });
    expect(labelAt).toEqual({ x: 200, y: 30 });
  });
});
