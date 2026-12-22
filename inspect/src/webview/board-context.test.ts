import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { boardContextOf } from './board-context';
import { chipView } from './ai-chip';

const item = (id: string, over: Partial<Item> = {}): Item => ({ id, kind: ItemKind.View, x: 10, y: 20, w: 390, h: 844, author: null, source: `${id}.json`, content: '', ...over });
const nameOf = (one: Item) => `name of ${one.id}`;
const board = { id: 'pricing', title: 'Pricing redesign', items: [item('a'), item('b', { kind: ItemKind.Doc }), item('c')] };

describe('boardContextOf', () => {
  it('names the board and the selected items so the agent sees what the user sees', () => {
    const text = boardContextOf(board, ['a', 'b'], nameOf);

    expect(text).toContain('Board: Pricing redesign (pricing)');
    expect(text).toContain('- a (view) "name of a" at 10,20 size 390x844');
    expect(text).toContain('- b (doc) "name of b"');
    expect(text).not.toContain('- c ');
  });

  it('says nothing is selected when nothing is', () => {
    expect(boardContextOf(board, [], nameOf)).toContain('selected: none (3 items on the board)');
  });

  it('shows as a chip named after the board', () => {
    expect(chipView(boardContextOf(board, ['a'], nameOf))).toMatchObject({ name: 'Board', place: 'Pricing redesign' });
  });
});
