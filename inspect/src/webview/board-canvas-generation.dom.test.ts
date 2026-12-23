import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { blankView, serializeView } from '../../../packages/boards/src/view';
import { ServerState } from '../messages';
import BoardCanvas from './BoardCanvas.svelte';
import { liveProps } from './live-props.svelte';

vi.mock('./canvas-shot', async (original) => ({ ...(await original<typeof import('./canvas-shot')>()), stillBlank: () => false }));

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = FakeObserver as never;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const SIDE = 400;
const SETTLE_MS = 900;
const SAME_ADDRESS = 'http://127.0.0.1:24100';
const board: Board = {
  id: 'b1',
  title: 'Board',
  items: [{ id: 'v1', kind: ItemKind.View, x: 0, y: 0, w: SIDE, h: SIDE, author: null, source: 'v1.json', content: serializeView(blankView('/pricing', null)) }]
};
const iframe = () => document.querySelector<HTMLIFrameElement>('[data-testid=board-canvas] iframe');

describe('a preview server that restarts on the same address', () => {
  it('makes every app view on a board load again', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
    const props = liveProps({
      pages: [],
      changed: null,
      board,
      focus: null,
      base: SAME_ADDRESS,
      picked: null,
      onpick: () => undefined,
      onlit: () => undefined,
      onexport: () => undefined,
      onedit: () => undefined,
      components: [],
      app: ServerState.Running,
      generation: 1
    });
    mounted = mount(BoardCanvas as never, { target: document.body, props });
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    flushSync();
    const before = iframe();
    expect(before).not.toBeNull();

    props.generation = 2;
    flushSync();

    expect(iframe()).not.toBeNull();
    expect(iframe()).not.toBe(before);
  });
});
