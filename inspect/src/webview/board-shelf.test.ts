import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { centreOf, shelved } from './board-shelf';

const item = (id: string, x: number, y: number): Item => ({ id, kind: ItemKind.Text, x, y, w: 100, h: 40, author: null, source: `${id}.txt`, content: id });

describe('items copied between boards', () => {
  it('keeps how the items sit against each other', () => {
    const [a, b] = shelved([item('a', 500, 300), item('b', 700, 360)]);

    expect([a.dx, a.dy, b.dx, b.dy]).toEqual([0, 0, 200, 60]);
  });

  it('lands the group where the paste points, centre by centre', () => {
    const [, b] = shelved([item('a', 500, 300), item('b', 700, 360)]);

    expect(centreOf(b, { x: 1000, y: 1000 })).toEqual({ x: 1250, y: 1080 });
  });

  it('keeps the file extension and the content', () => {
    expect(shelved([item('a', 0, 0)])[0]).toMatchObject({ ext: 'txt', content: 'a', kind: ItemKind.Text });
  });
});
