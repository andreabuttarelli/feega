import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Ask, Reply } from '../../../packages/boards/src/files';
import { ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { ToHost } from '../messages';

type Svelte = typeof import('svelte');

let svelte: Svelte;
const flushSync = () => svelte.flushSync();

const SETTLE_MS = 5000;
const PRESS_AT = { x: 200, y: 200 };

const text = (id: string, x: number, y: number): Item => ({ id, kind: ItemKind.Text, x, y, w: 100, h: 100, author: null, source: `${id}.md`, content: id });

const fakeHost = (disk: Board[]) => (heard: (id: number, reply: Reply) => void) => (message: { kind: unknown; id?: number; ask?: Ask }) => {
  if (message.kind !== ToHost.Boards) {
    return;
  }
  const ask = message.ask!;
  const answer: Reply = ask.op === 'list' ? { ok: true, boards: structuredClone(disk) } : { ok: true };
  setTimeout(() => heard(message.id!, answer), 0);
};

const fire = (target: Element, type: string, at: { x: number; y: number }) => {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX: at.x, clientY: at.y }));
  flushSync();
};

let mounted: ReturnType<Svelte['mount']> | null = null;

class IdleSocket {
  addEventListener() {}
  send() {}
  close() {}
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', IdleSocket);
  Element.prototype.setPointerCapture = () => undefined;
});

afterEach(() => {
  mounted && svelte.unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function show(disk: Board[]) {
  vi.resetModules();
  svelte = await import('svelte');
  const state = await import('./boards-state.svelte');
  const { default: BoardCanvas } = await import('./BoardCanvas.svelte');
  state.connectBoards(fakeHost(disk)(state.heardBoards) as never);
  await vi.advanceTimersByTimeAsync(SETTLE_MS);
  state.openBoard('b');
  mounted = svelte.mount(BoardCanvas as never, {
    target: document.body,
    props: {
      pages: [],
      changed: null,
      focus: null,
      base: null,
      picked: null,
      onpick: () => undefined,
      onlit: () => undefined,
      onexport: () => undefined,
      onedit: () => undefined,
      components: [],
      app: 'idle',
      get board() {
        return state.boardOf('b')!;
      }
    }
  });
  flushSync();

  return state;
}

const itemEl = (id: string) => document.querySelector(`[data-item="${id}"]`)!;

const refreshMidGesture = async (state: Awaited<ReturnType<typeof show>>) => {
  const answered = state.refresh();
  await vi.advanceTimersByTimeAsync(SETTLE_MS);
  await answered;
};

it('the last position the hand left survives a refresh in the middle of the drag', async () => {
  const disk = [{ id: 'b', title: 'B', items: [text('a', 0, 0)] }];
  const state = await show(disk);
  const el = itemEl('a');

  fire(el, 'pointerdown', PRESS_AT);
  fire(el, 'pointermove', { x: PRESS_AT.x + 50, y: PRESS_AT.y });
  await refreshMidGesture(state);
  fire(el, 'pointermove', { x: PRESS_AT.x + 300, y: PRESS_AT.y + 40 });
  fire(el, 'pointerup', { x: PRESS_AT.x + 300, y: PRESS_AT.y + 40 });
  await vi.advanceTimersByTimeAsync(SETTLE_MS);

  const placed = state.boards.list[0].items[0];
  expect([placed.x, placed.y]).toEqual([300, 40]);
  expect([disk[0].items[0].x, disk[0].items[0].y]).toEqual([0, 0]);
});

it('several selected items all keep the last position through the refresh', async () => {
  const disk = [{ id: 'b', title: 'B', items: [text('a', 0, 0), text('c', 400, 0)] }];
  const state = await show(disk);
  state.boards.selected = ['a', 'c'];
  flushSync();
  const el = itemEl('a');

  fire(el, 'pointerdown', PRESS_AT);
  fire(el, 'pointermove', { x: PRESS_AT.x + 50, y: PRESS_AT.y });
  await refreshMidGesture(state);
  fire(el, 'pointermove', { x: PRESS_AT.x + 120, y: PRESS_AT.y + 70 });
  fire(el, 'pointerup', { x: PRESS_AT.x + 120, y: PRESS_AT.y + 70 });
  await vi.advanceTimersByTimeAsync(SETTLE_MS);

  const [a, c] = state.boards.list[0].items;
  expect([a.x, a.y, c.x, c.y]).toEqual([120, 70, 520, 70]);
});

it('a resize keeps the last size the hand left through the refresh', async () => {
  const disk = [{ id: 'b', title: 'B', items: [text('a', 0, 0)] }];
  const state = await show(disk);
  state.boards.selected = ['a'];
  flushSync();
  const grip = itemEl('a').querySelector('[data-grip="se"]')!;

  fire(grip, 'pointerdown', PRESS_AT);
  fire(grip, 'pointermove', { x: PRESS_AT.x + 20, y: PRESS_AT.y + 20 });
  await refreshMidGesture(state);
  fire(grip, 'pointermove', { x: PRESS_AT.x + 100, y: PRESS_AT.y + 60 });
  fire(grip, 'pointerup', { x: PRESS_AT.x + 100, y: PRESS_AT.y + 60 });
  await vi.advanceTimersByTimeAsync(SETTLE_MS);

  const placed = state.boards.list[0].items[0];
  expect([placed.w, placed.h]).toEqual([200, 160]);
});
