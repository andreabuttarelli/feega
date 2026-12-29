import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { ItemKind, type Board } from '../../../packages/boards/src/model';
import { ServerState } from '../messages';
import BoardCanvas from './BoardCanvas.svelte';
import { boardFacts } from './board-facts';
import { liveProps } from './live-props.svelte';

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const SERVER_WORDS = /running|restarting|start the app|start with feega|server/i;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const frame = { id: 'f1', kind: ItemKind.Frame, x: 0, y: 0, w: 400, h: 400, author: null, source: 'f1.svelte', content: '<div></div>', name: 'Launch poster' };
const board: Board = { id: 'b1', title: 'Board', items: [frame] };

describe('a board while the app is off', () => {
  it('names each frame without a picture and never speaks of the app', () => {
    const props = liveProps({ pages: [], changed: null, board, focus: null, base: null, picked: null, onpick: () => undefined, onlit: () => undefined, onexport: () => undefined, onedit: () => undefined, components: [], app: ServerState.Stopped, generation: 1 });
    mounted = mount(BoardCanvas as never, { target: document.body, props });
    flushSync();

    expect(document.querySelector('[data-testid=board-frame-placeholder]')?.textContent).toBe('Launch poster');
    expect(document.body.textContent).not.toMatch(SERVER_WORDS);
  });

  it('tells an agent the frame cannot be measured yet, not to start anything', async () => {
    const reply = await boardFacts(board, 'f1', () => null);

    expect(reply.note).not.toMatch(SERVER_WORDS);
  });
});
