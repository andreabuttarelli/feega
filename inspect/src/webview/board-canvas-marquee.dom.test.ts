import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { ServerState } from '../messages';
import BoardCanvas from './BoardCanvas.svelte';
import { boards } from './boards-state.svelte';
import { liveProps } from './live-props.svelte';

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  boards.selected = [];
});

const board: Board = { id: 'b1', title: 'Board', items: [{ id: 'n1', kind: ItemKind.Text, x: 0, y: 0, w: 400, h: 400, author: null, source: 'n1.md', content: 'note' }] };
const pointer = (type: string, at: number) => new MouseEvent(type, { bubbles: true, clientX: at, clientY: at, button: 0 });

describe('a marquee released before the next frame', () => {
  it('selects what it covered', () => {
    const props = liveProps({ pages: [], changed: null, board, focus: null, base: null, picked: null, onpick: () => undefined, onlit: () => undefined, onexport: () => undefined, onedit: () => undefined, components: [], app: ServerState.Running, generation: 1 });
    mounted = mount(BoardCanvas as never, { target: document.body, props });
    flushSync();

    document.querySelector('[data-testid=board-canvas]')!.dispatchEvent(pointer('pointerdown', 1));
    window.dispatchEvent(pointer('pointermove', 300));
    window.dispatchEvent(pointer('pointerup', 300));

    expect(boards.selected).toEqual(['n1']);
  });
});
