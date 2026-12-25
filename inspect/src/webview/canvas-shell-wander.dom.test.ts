import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { BRIDGE_READY, LOCATION } from '../messages';
import CanvasShell from './CanvasShell.svelte';
import { liveProps } from './live-props.svelte';

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const SIDE = 400;
const SETTLE_MS = 1500;
const PHONE = '/a::phone';
const box = { route: '/a', dynamic: false, target: '/a', y: 0, width: SIDE, height: SIDE, pageHeight: SIDE };
const frames = [
  { ...box, key: '/a::desktop', size: 'desktop', x: 0 },
  { ...box, key: PHONE, size: 'phone', x: SIDE }
];

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  document.body.innerHTML = '';
});

it('tells which page a card went to by itself, on any device', async () => {
  HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 2000 }) as DOMRect;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
  const onwander = vi.fn();
  const props = liveProps({ frames, bounds: { x: 0, y: 0, width: 2 * SIDE, height: SIDE }, label: 'Pages', testid: 'shell', frameLabel: () => '', srcOf: () => 'http://localhost/a', hitOf: () => ({ label: '', description: '', enabled: true }), onopen: () => undefined, onclose: () => undefined, card: createRawSnippet(() => ({ render: () => '<i></i>' })), maxLoading: 2, onwander });
  mounted = mount(CanvasShell as never, { target: document.body, props });
  flushSync();
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  const source = document.querySelector<HTMLIFrameElement>(`[data-key="${PHONE}"] iframe`)!.contentWindow;
  const say = (type: string, path: string) => window.dispatchEvent(new MessageEvent('message', { source, data: { type, path } }));

  say(BRIDGE_READY, '/a');
  say(LOCATION, '/a?tab=2');
  expect(onwander).not.toHaveBeenCalled();

  say(LOCATION, '/__feega/mount?file=src%2Flib%2FCard.svelte');
  say(LOCATION, '/feega-not-found');
  expect(onwander).not.toHaveBeenCalled();

  say(LOCATION, '/b');
  expect(onwander).toHaveBeenLastCalledWith('/b');

  say(BRIDGE_READY, '/c');
  expect(onwander).toHaveBeenLastCalledWith('/c');
});
