import { afterEach, expect, it, vi } from 'vitest';
import type { Ask } from '../../../packages/boards/src/files';
import { ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { ToHost } from '../messages';
import { boardOf, boards, boardsChanged, checkpoint, closeBoards, connectBoards, flushBoards, heardBoards, peerMoved, place, undo, writeContent } from './boards-state.svelte';

const note = (id: string, x: number): Item => ({ id, kind: ItemKind.Text, x, y: 0, w: 100, h: 50, author: null, source: `${id}.txt`, content: id });

let kept: Board;
let asks: Ask[];

async function open() {
  kept = { id: 'launch', title: 'Launch', items: [note('a', 0), note('b', 400)] };
  asks = [];
  connectBoards((message) => {
    if (message.kind !== ToHost.Boards) {
      return;
    }
    asks.push(message.ask);
    heardBoards(message.id, message.ask.op === 'list' ? { ok: true, boards: [structuredClone(kept)] } : { ok: true });
  });
  await vi.waitFor(() => expect(boards.loaded).toBe(true));
}

const at = (id: string) => boardOf('launch')!.items.find((one) => one.id === id)!;
const boxOf = (id: string, x: number) => ({ id, x, y: 0, w: 100, h: 50 });

afterEach(closeBoards);

it('undoes only my own drag when someone else moved another item meanwhile', async () => {
  await open();
  checkpoint('launch');
  place('launch', [boxOf('a', 90)], false);
  kept.items[1].x = 700;
  boardsChanged();
  await vi.waitFor(() => expect(at('b').x).toBe(700));

  undo('launch');
  expect([at('a').x, at('b').x]).toEqual([0, 700]);
});

it('undoes only my own drag when someone else is still dragging', async () => {
  await open();
  checkpoint('launch');
  place('launch', [boxOf('a', 90)], false);
  peerMoved('launch', [boxOf('b', 555)]);

  undo('launch');
  expect([at('a').x, at('b').x]).toEqual([0, 555]);
});

it('hands over what is typed at once when the page goes away', async () => {
  await open();
  writeContent('launch', 'a', 'typed');
  place('launch', [boxOf('b', 420)], false);
  flushBoards();

  expect(asks.filter((one) => one.op !== 'list')).toEqual([
    { op: 'place', board: 'launch', boxes: [{ id: 'b', x: 420 }] },
    { op: 'update', board: 'launch', id: 'a', patch: { content: 'typed', base: 'a' } }
  ]);
});

it('starts from nothing when another board opens', async () => {
  await open();
  closeBoards();
  expect([boards.list, boards.open, boards.loaded]).toEqual([[], null, false]);
});
