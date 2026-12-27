import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INPUT, INPUT_EVENT, INPUT_ON } from '../messages';
import CanvasShell from './CanvasShell.svelte';
import { liveProps } from './live-props.svelte';

vi.mock('./canvas-shot', async (original) => ({ ...(await original<typeof import('./canvas-shot')>()), stillBlank: () => false }));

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
const SETTLE_MS = 900;
const KEY = '/pricing::full';
const frame = { key: KEY, route: '/pricing', size: 'full', dynamic: false, target: '/pricing', x: 0, y: 0, width: SIDE, height: SIDE, pageHeight: SIDE };

async function show() {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: SIDE });
  HTMLElement.prototype.getBoundingClientRect = () => ({ left: 10, top: 20, width: SIDE / 2, height: SIDE / 2 }) as DOMRect;
  const onopen = vi.fn();
  const scrollInside = vi.fn();
  const onhover = vi.fn();
  const props = liveProps({
    frames: [frame],
    bounds: { x: 0, y: 0, width: SIDE, height: SIDE },
    label: 'Pages',
    testid: 'shell',
    frameLabel: () => '',
    srcOf: () => 'http://localhost:5173/pricing',
    hitOf: () => ({ label: '', description: '', enabled: true }),
    onopen,
    onhover,
    onclose: () => undefined,
    card: createRawSnippet(() => ({ render: () => '<i></i>' })),
    editing: null as string | null,
    native: KEY,
    scrollInside,
    still: { scale: 1, x: 0, y: 0 }
  });
  mounted = mount(CanvasShell as never, { target: document.body, props });
  flushSync();
  const page = iframe().contentWindow!;
  const posted = vi.spyOn(page, 'postMessage').mockImplementation(() => undefined);
  iframe().dispatchEvent(new Event('load'));
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  flushSync();
  const say = (data: unknown) => (window.dispatchEvent(new MessageEvent('message', { data, source: page })), flushSync());

  return { props, posted, onopen, onhover, scrollInside, say };
}

const hit = () => document.querySelector<HTMLElement>('[data-testid=canvas-open]')!;
const iframe = () => document.querySelector<HTMLIFrameElement>('[data-testid=canvas-frame] iframe')!;
const lets = () => hit().classList.contains('passthrough');

describe('a page that takes its own input', () => {
  it('keeps the overlay until the page answers, for a page with an old bridge', async () => {
    const { posted, scrollInside } = await show();

    expect(posted).toHaveBeenCalledWith({ type: INPUT, on: true }, expect.anything());
    expect(lets()).toBe(false);

    hit().dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true }));
    expect(scrollInside).toHaveBeenCalled();
  });

  it('leaves the canvas still when WebKit repeats on the frame a wheel the page already took', async () => {
    const { say, scrollInside } = await show();
    say({ type: INPUT_ON });

    iframe().dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true }));
    iframe().dispatchEvent(new WheelEvent('wheel', { deltaY: 40, ctrlKey: true, bubbles: true, cancelable: true }));
    expect(scrollInside).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLElement>('.canvas')!.dataset.scale).toBe('1');

    hit().dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true }));
    expect(scrollInside).toHaveBeenCalledOnce();
  });

  it('turns a click inside the page into a click on the frame, scaled', async () => {
    const { say, onopen } = await show();
    say({ type: INPUT_ON });

    say({ type: INPUT_EVENT, kind: 'click', x: 100, y: 40, shiftKey: true });

    expect(lets()).toBe(true);
    expect(onopen.mock.calls[0][1]).toMatchObject({ clientX: 60, clientY: 40, shiftKey: true });
  });

  it('ends the hover when the pointer moves onto a handle of the editor', async () => {
    const { say, onhover } = await show();
    say({ type: INPUT_ON });
    say({ type: INPUT_EVENT, kind: 'pointermove', x: 10, y: 10, buttons: 0 });
    expect(onhover).toHaveBeenLastCalledWith(frame);

    document.body.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));

    expect(onhover).toHaveBeenLastCalledWith(null);
  });

  it('takes the pointer back while the editor drags something over the page, and while text is written', async () => {
    const { props, posted, say } = await show();
    say({ type: INPUT_ON });

    window.dispatchEvent(new Event('dragenter'));
    flushSync();
    expect(lets()).toBe(false);
    window.dispatchEvent(new Event('drop'));
    flushSync();
    expect(lets()).toBe(true);

    props.editing = KEY;
    flushSync();
    expect(posted).toHaveBeenLastCalledWith({ type: INPUT, on: false }, expect.anything());
  });
});
