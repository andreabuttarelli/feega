import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { ToHost, type ViewMessage } from '../messages';
import BoardsGrid from './BoardsGrid.svelte';
import { connectBoards, heardBoards } from './boards-state.svelte';

const picture = 'data:image/webp;base64,AAAA';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const board: Board = { id: 'b1', title: 'Board', items: [{ id: 'f1', kind: ItemKind.Frame, x: 0, y: 0, w: 400, h: 400, author: null, source: 'f1.svelte', content: '<div></div>' }] };

describe('the list of boards', () => {
  it('shows the saved picture of a board', async () => {
    connectBoards(((message: { kind: ToHost; id: number; ask: { op: string } }) => {
      const reply = message.ask.op === 'pictures' ? { ok: true as const, shots: { f1: { stamp: 's', picture, older: false } } } : { ok: true as const, boards: [board] };
      queueMicrotask(() => heardBoards(message.id, reply));
    }) as never);
    mounted = mount(BoardsGrid, { target: document.body, props: { boards: [board], onopen: () => undefined, onnew: () => undefined } });
    flushSync();

    await vi.waitFor(() => expect(document.querySelector('img')?.getAttribute('src')).toBe(picture));
  });
});
