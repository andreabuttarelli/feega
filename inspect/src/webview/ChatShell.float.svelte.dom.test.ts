// @vitest-environment jsdom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import ChatShell from './ChatShell.svelte';
import { ColumnWidth } from './chat-layout';
import { ChatSide, freshLayout, loneView } from './pane-layout';
import { SHELL } from './shell-plan';
import { ChatZ } from './chat-stack';

type Trigger = (entries: { target: Element }[]) => void;

class FakeResizeObserver {
  static triggers: Trigger[] = [];

  constructor(trigger: Trigger) {
    FakeResizeObserver.triggers.push(trigger);
  }

  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

const original = globalThis.ResizeObserver;
const empty = createRawSnippet(() => ({ render: () => '<i></i>' }));
let shown: ReturnType<typeof mount>;

afterEach(() => {
  unmount(shown);
  document.body.replaceChildren();
  globalThis.ResizeObserver = original;
  FakeResizeObserver.triggers = [];
});

it('clamps a restored floating chat again once the shell has its real size', () => {
  globalThis.ResizeObserver = FakeResizeObserver as never;
  const onfloatchange = vi.fn();
  const saved = { x: 900, y: 500, w: 400, h: 300, shrunk: false };
  const props = $state({ plan: SHELL, pieces: {}, width: ColumnWidth.Wanted, dragged: null as number | null, resumed: null, widthKey: null, page: empty, pageHidden: false, projectDrawn: true, thumbing: false, side: ChatSide.Left, onside: () => {}, room: { w: 0, h: 0 }, views: { layout: freshLayout('home'), views: loneView('home'), keeps: [], headed: false, lead: 'home', holds: () => true, strip: empty, head: empty, body: empty, onlayout: () => {}, onfocus: () => {}, onplace: () => {}, canplace: () => false }, pill: empty, over: empty, dialogs: empty, floating: true, floatKey: 'f', resumedFloat: saved, onfloatchange, onback: () => {} });
  shown = mount(ChatShell, { target: document.body, props });
  flushSync();

  const main = document.querySelector<HTMLElement>('[data-testid=chat-shell]')!;
  const width = 500;
  const height = 400;
  Object.defineProperty(main, 'clientWidth', { configurable: true, get: () => width });
  Object.defineProperty(main, 'clientHeight', { configurable: true, get: () => height });
  FakeResizeObserver.triggers.forEach((trigger) => trigger([{ target: main }]));
  flushSync();

  expect(Number(main.style.getPropertyValue('--float-z'))).toBeGreaterThan(ChatZ.Window);
  expect(onfloatchange.mock.calls.at(-1)?.[0]).toMatchObject({ x: 100, y: 100, w: 400, h: 300 });
});
