import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import CanvasShell from './CanvasShell.svelte';
import { liveProps } from './live-props.svelte';

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = FakeObserver as never;
globalThis.PointerEvent ??= MouseEvent as never;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const SIDE = 400;
const SETTLE_MS = 1500;
const DRAG_PX = 200;
const frame = { key: '/a::full', route: '/a', size: 'full', dynamic: false, target: '/a', x: 0, y: 0, width: SIDE, height: SIDE, pageHeight: SIDE };

async function pressAndDrag(claims: () => boolean) {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
  HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 2000 }) as DOMRect;
  const props = liveProps({
    frames: [frame],
    bounds: { x: 0, y: 0, width: SIDE, height: SIDE },
    label: 'Pages',
    testid: 'shell',
    frameLabel: () => '',
    srcOf: () => 'http://localhost/a',
    hitOf: () => ({ label: '', description: '', enabled: true }),
    onopen: () => undefined,
    onclose: () => undefined,
    card: createRawSnippet(() => ({ render: () => '<i></i>' })),
    claims
  });
  mounted = mount(CanvasShell as never, { target: document.body, props });
  flushSync();
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  const hit = document.querySelector<HTMLElement>('[data-testid=canvas-open]')!;
  const world = () => document.querySelector<HTMLElement>('.world')!.getAttribute('style');
  const before = world();
  hit.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 100 + DRAG_PX, clientY: 100 }));
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 100 + 2 * DRAG_PX, clientY: 100 }));
  flushSync();
  await new Promise((resolve) => setTimeout(resolve, 100));

  return world() !== before;
}

describe('CanvasShell', () => {
  it('pans the canvas when a press drags on it', async () => {
    expect(await pressAndDrag(() => false)).toBe(true);
  });

  it('does not pan while the owner of the press claims it', async () => {
    expect(await pressAndDrag(() => true)).toBe(false);
  });
});
