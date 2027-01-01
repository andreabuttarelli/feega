import { afterEach, describe, expect, it } from 'vitest';
import { Route, Side, parseConnector, serializeConnector } from '../../../packages/boards/src/connector';
import { ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { ShapeId, blankShape, serializeShape } from '../../../packages/boards/src/shape';
import { boards, checkpoint, closeBoards, duplicate, place, removeItems, undo } from './boards-state.svelte';

const shape = (id: string, x: number, y: number): Item => ({ id, kind: ItemKind.Shape, x, y, w: 100, h: 60, author: null, source: `${id}.json`, content: serializeShape({ ...blankShape(ShapeId.Rect), title: id }) });

const linked = (): Board => ({
  id: 'b',
  title: 'B',
  items: [
    shape('a', 0, 0),
    shape('b', 300, 100),
    { id: 'w', kind: ItemKind.Connector, x: 100, y: 30, w: 200, h: 100, author: null, source: 'w.json', content: serializeConnector({ from: { item: 'a', side: Side.E, x: 0, y: 0 }, to: { item: 'b', side: Side.W, x: 0, y: 0 }, route: Route.Elbow, label: '', startArrow: false, endArrow: true }) }
  ]
});

const load = (board: Board) => {
  boards.list = [board];
  boards.open = board.id;
  boards.selected = [];
};

afterEach(() => closeBoards());

describe('diagram items in board state', () => {
  it('duplicates connected shapes with their copy linked to the copies', () => {
    load(linked());
    duplicate('b', ['a', 'b']);
    const items = boards.list[0].items;
    const wires = items.filter((one) => one.kind === ItemKind.Connector);
    const added = items.slice(3);
    const copies = added.filter((one) => one.kind === ItemKind.Shape).map((one) => one.id);
    const wire = parseConnector(wires[1].content)!;

    expect(items).toHaveLength(6);
    expect(copies).toHaveLength(2);
    expect(wire.from.item).toBe(copies[0]);
    expect(wire.to.item).toBe(copies[1]);
    expect(boards.selected).toEqual(added.map((one) => one.id));
  });

  it('frees the connector end where the deleted shape was', () => {
    load(linked());
    removeItems('b', ['a']);
    const wire = parseConnector(boards.list[0].items.find((one) => one.id === 'w')!.content)!;

    expect(boards.list[0].items.map((one) => one.id)).toEqual(['b', 'w']);
    expect(wire.from).toEqual({ item: null, side: null, x: 100, y: 30 });
  });

  it('undo restores a connected drag once', () => {
    const board = linked();
    load(board);
    checkpoint('b');
    Object.assign(board.items.find((one) => one.id === 'a')!, { x: 80 });
    Object.assign(board.items.find((one) => one.id === 'w')!, { x: 180 });
    place('b', [{ id: 'a', x: 80, y: 0, w: 100, h: 60 }, { id: 'w', x: 180, y: 30, w: 200, h: 100 }], false);
    undo('b');

    expect(boards.list[0].items.find((one) => one.id === 'a')).toMatchObject({ x: 0, y: 0 });
    expect(boards.list[0].items.find((one) => one.id === 'w')).toMatchObject({ x: 100, y: 30 });
  });
});
