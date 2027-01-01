import { describe, expect, it } from 'vitest';
import { Route, Side, parseConnector, serializeConnector, type ConnectorContent } from '../../../packages/boards/src/connector';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { FillId, ShapeId, blankShape, parseShape, serializeShape } from '../../../packages/boards/src/shape';
import { createSteps } from './board-edit';
import { copyPlan, dragIds, releasedEnds } from './board-diagram';

const shape = (id: string, x: number, y: number, kind: ShapeId = ShapeId.Rect, w = 100, h = 60): Item => ({
  id,
  kind: ItemKind.Shape,
  x,
  y,
  w,
  h,
  author: null,
  source: `${id}.json`,
  content: serializeShape({ ...blankShape(kind), title: id })
});

const connector = (id: string, from: ConnectorContent['from'], to: ConnectorContent['to'], x = 0, y = 0, w = 100, h = 40): Item => {
  const content = serializeConnector({ from, to, route: Route.Elbow, label: '', startArrow: false, endArrow: true });

  return { id, kind: ItemKind.Connector, x, y, w, h, author: null, source: `${id}.json`, content };
};

const linked = (): Item[] => [
  shape('a', 0, 0),
  shape('b', 300, 100),
  connector('w', { item: 'a', side: Side.E, x: 0, y: 0 }, { item: 'b', side: Side.W, x: 0, y: 0 }, 100, 30, 200, 100)
];

describe('diagram copies', () => {
  it('keeps copied shapes linked to each other and not to the originals', () => {
    let next = 0;
    const plan = copyPlan(linked(), ['a', 'b'], () => `copy-${++next}`, { dx: 32, dy: 32 });
    const made = plan.map((one) => ({ id: one.id, kind: one.kind, content: one.content }));
    const wire = parseConnector(made.find((one) => one.kind === ItemKind.Connector)!.content)!;
    const ids = made.filter((one) => one.kind === ItemKind.Shape).map((one) => one.id);

    expect(made).toHaveLength(3);
    expect(ids).toHaveLength(2);
    expect(wire.from.item).toBe(ids[0]);
    expect(wire.to.item).toBe(ids[1]);
    expect([wire.from.item, wire.to.item]).not.toContain('a');
    expect([wire.from.item, wire.to.item]).not.toContain('b');
  });

  it('moves a copied free end with the copy', () => {
    const free = connector('w', { item: null, side: null, x: 10, y: 20 }, { item: 'a', side: Side.W, x: 0, y: 0 });
    const [one] = copyPlan([shape('a', 100, 100), free], ['w'], () => 'copy-w', { dx: 32, dy: 40 });
    const content = parseConnector(one.content)!;

    expect(content.from).toMatchObject({ item: null, x: 42, y: 60 });
    expect(content.to.item).toBe('a');
  });
});

describe('deleting a shape', () => {
  it('leaves its connectors with a free end where the shape was', () => {
    const items = linked();
    const changes = releasedEnds(items, ['a']);
    const content = parseConnector(changes[0].content)!;

    expect(changes).toHaveLength(1);
    expect(changes[0].id).toBe('w');
    expect(content.from).toEqual({ item: null, side: null, x: 100, y: 30 });
    expect(content.to.item).toBe('b');
  });

  it('leaves a connector between two deleted shapes with two free ends', () => {
    const content = parseConnector(releasedEnds(linked(), ['a', 'b'])[0].content)!;

    expect(content.from).toMatchObject({ item: null, x: 100, y: 30 });
    expect(content.to).toMatchObject({ item: null, x: 300, y: 130 });
  });
});

describe('dragging a section', () => {
  it('moves its contents once, also when a content item is selected too', () => {
    const items = [shape('sec', 0, 0, ShapeId.Section, 400, 300), shape('a', 40, 60), shape('b', 60, 100), shape('out', 600, 0)];
    const ids = dragIds(items, 'sec', ['sec', 'a']);

    expect(ids).toEqual(['sec', 'a', 'b']);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('does not move connectors as boxes; they follow their items', () => {
    const items = [...linked(), shape('sec', -20, -20, ShapeId.Section, 500, 300)];

    expect(dragIds(items, 'sec', ['sec'])).toEqual(['sec', 'a', 'b']);
  });
});

describe('undo of a connected drag', () => {
  it('restores the shape and the connector box together', () => {
    const steps = createSteps();
    const items = linked();
    const before = items.map((one) => ({ ...one }));
    steps.begin(items.map((one) => ({ ...one })));
    const a = items.find((one) => one.id === 'a')!;
    const wire = items.find((one) => one.id === 'w')!;
    Object.assign(a, { x: 80, y: 40 });
    Object.assign(wire, { x: 180, y: 70 });
    steps.settle(items.map((one) => ({ ...one })));
    const reverted = steps.undo(items.map((one) => ({ ...one })))!;

    expect(reverted.items.find((one) => one.id === 'a')).toMatchObject({ x: 0, y: 0 });
    expect(reverted.items.find((one) => one.id === 'w')).toMatchObject({ x: 100, y: 30 });
    expect(reverted.items).toHaveLength(before.length);
  });
});

describe('shape helpers stay in the registry', () => {
  it('round-trips a filled section', () => {
    const content = serializeShape({ ...blankShape(ShapeId.Section), fill: FillId.Orange });

    expect(parseShape(content)).toMatchObject({ shape: ShapeId.Section, fill: FillId.Orange });
  });
});
