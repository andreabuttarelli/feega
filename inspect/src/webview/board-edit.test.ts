import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { cascade, diffItems, createSteps, inside, rectOf } from './board-edit';

const item = (id: string, over: Partial<Item> = {}): Item => ({ id, kind: ItemKind.Text, x: 0, y: 0, w: 100, h: 50, author: null, source: `${id}.txt`, content: id, ...over });

describe('diffItems', () => {
  it('turns an undo into the asks that restore the files', () => {
    const before = [item('a'), item('b')];
    const after = [item('a', { x: 5 }), item('c'), item('b', { content: 'edited' })];
    const asks = diffItems('bd', after, before);

    expect(asks.map((ask) => ask.op)).toEqual(['remove', 'place', 'update']);
    expect(diffItems('bd', before, after).map((ask) => ask.op)).toEqual(['add', 'place', 'update', 'order']);
  });

  it('turns a hide and a lock into updates and back', () => {
    const shown = [item('a')];
    const hidden = [item('a', { hidden: true, locked: true })];

    expect(diffItems('bd', shown, hidden)).toEqual([{ op: 'update', board: 'bd', id: 'a', patch: { hidden: true, locked: true } }]);
    expect(diffItems('bd', hidden, shown)).toEqual([{ op: 'update', board: 'bd', id: 'a', patch: { hidden: false, locked: false } }]);
  });

  it('undoes and redoes a hide', () => {
    const steps = createSteps();
    const now = [item('a')];
    steps.begin(now);
    const hidden = [item('a', { hidden: true })];
    steps.settle(hidden);

    expect(steps.undo(hidden)!.items[0].hidden).toBeFalsy();
    expect(steps.redo(now)!.items[0].hidden).toBe(true);
  });

  it('is empty when nothing changed', () => {
    expect(diffItems('bd', [item('a')], [item('a')])).toEqual([]);
  });
});

describe('marquee', () => {
  it('picks items the rectangle touches, in any direction, negative coordinates included', () => {
    const items = [item('a', { x: -300, y: -300 }), item('b', { x: 500, y: 500 })];

    expect(inside(items, rectOf({ x: 10, y: 10 }, { x: -250, y: -280 }))).toEqual(['a']);
    expect(inside(items, rectOf({ x: -400, y: -400 }, { x: 700, y: 700 }))).toEqual(['a', 'b']);
  });
});

describe('steps', () => {
  const act = (now: Item[], change: (items: Item[]) => Item[]) => {
    const steps = createSteps();
    steps.begin(now);
    const after = change(now.map((one) => ({ ...one })));
    steps.settle(after);

    return { steps, after };
  };

  it('walks back and forward, and a new edit drops the redo stack', () => {
    const { steps, after } = act([item('a')], (items) => [...items, item('b')]);
    const back = steps.undo(after)!;
    expect(back.items.map((one) => one.id)).toEqual(['a']);
    expect(steps.redo(back.items)!.items.map((one) => one.id)).toEqual(['a', 'b']);
    steps.begin([item('a')]);
    steps.settle([item('a'), item('c')]);
    expect(steps.redo([])).toBeNull();
  });

  it('undo keeps an item another writer added', () => {
    const { steps, after } = act([item('a'), item('b')], (items) => items.map((one) => (one.id === 'a' ? { ...one, x: 40 } : one)));
    const now = [...after, item('doc', { kind: ItemKind.Doc })];
    const back = steps.undo(now)!;

    expect(back.items.map((one) => one.id)).toEqual(['a', 'b', 'doc']);
    expect(back.items[0].x).toBe(0);
    expect(back.kept).toEqual([]);
  });

  it('undo leaves content another writer changed and says so', () => {
    const { steps, after } = act([item('a')], (items) => items.map((one) => ({ ...one, content: 'mine' })));
    const back = steps.undo(after.map((one) => ({ ...one, content: 'theirs' })))!;

    expect(back.items[0].content).toBe('theirs');
    expect(back.kept).toEqual(['a']);
  });

  it('undo of a move leaves an item another writer deleted', () => {
    const { steps, after } = act([item('a'), item('b')], (items) => items.map((one) => ({ ...one, x: 9 })));
    const back = steps.undo(after.filter((one) => one.id !== 'b'))!;

    expect(back.items.map((one) => one.id)).toEqual(['a']);
    expect(back.items[0].x).toBe(0);
    expect(back.kept).toEqual(['b']);
  });

  it('undo of a delete brings the item back where it was and keeps the rest', () => {
    const { steps, after } = act([item('a'), item('b'), item('c')], (items) => items.filter((one) => one.id !== 'b'));
    const back = steps.undo([...after, item('doc')])!;

    expect(back.items.map((one) => one.id)).toEqual(['a', 'b', 'c', 'doc']);
  });

  it('undo of my reorder keeps the order another writer gave their items', () => {
    const { steps, after } = act([item('a'), item('b'), item('c')], (items) => [items[2], items[0], items[1]]);
    const back = steps.undo([...after, item('doc')])!;

    expect(back.items.map((one) => one.id)).toEqual(['a', 'b', 'c', 'doc']);
  });

  it('undo of my reorder is left alone when another writer reordered too', () => {
    const { steps, after } = act([item('a'), item('b'), item('c')], (items) => [items[2], items[0], items[1]]);
    const back = steps.undo([after[1], after[0], after[2]])!;

    expect(back.items.map((one) => one.id)).toEqual(['a', 'c', 'b']);
    expect(back.kept.length).toBeGreaterThan(0);
  });

  it('redo applies only my change on top of what others did since', () => {
    const { steps, after } = act([item('a'), item('b')], (items) => items.map((one) => (one.id === 'a' ? { ...one, x: 40 } : one)));
    const back = steps.undo([...after, item('doc')])!;
    const forward = steps.redo(back.items)!;

    expect(forward.items.map((one) => one.id)).toEqual(['a', 'b', 'doc']);
    expect(forward.items[0].x).toBe(40);
  });
});
