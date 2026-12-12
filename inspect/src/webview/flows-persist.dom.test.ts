import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LateCacheHarness from './LateCacheHarness.svelte';
import PagesCanvas from './PagesCanvas.svelte';
import { adoptCache } from './canvas-cache';
import { sessionSnaps } from './canvas-session';
import { FLOWS_VIEW_VERSION, emptyFlowsView, type FlowsViewState } from './flows-view-state';
import { ExampleKind, type PageRow } from './pages';
import { Size } from './sizes';

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = FakeObserver as never;

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 1600 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 1000 });
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  sessionSnaps.clear();
  document.body.innerHTML = '';
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const SAVE_WAIT_MS = 450;
const PICTURE = 'data:image/png;base64,CACHED';

const rows: PageRow[] = [
  { route: '/', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] },
  { route: '/about', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] }
];

const open = (props: object = {}) => {
  mounted = mount(PagesCanvas as never, { target: document.body, props: { rows, base: 'http://127.0.0.1:9', onopen: () => undefined, onadd: () => undefined, oncomment: () => undefined, onclose: () => undefined, changed: null, ...props } });
  flushSync();
};

const world = () => document.querySelector<HTMLElement>('[data-testid=pages-canvas] .world')!.style.transform;
const canvas = () => document.querySelector<HTMLElement>('[data-testid=pages-canvas]')!;
const frame = (key: string) => document.querySelector(`[data-testid=canvas-frame][data-key="${key}"]`)!;

const saved: FlowsViewState = { v: FLOWS_VIEW_VERSION, view: { scale: 0.37, x: -812, y: 144 }, devices: { '/about': [Size.Phone] }, open: [], navOpen: [] };

describe('the Flows canvas when it is opened again', () => {
  it('lands where the user left it', async () => {
    open({ restored: saved });
    await wait(50);
    flushSync();

    expect(world()).toBe('translate(-812px,144px) scale(0.37)');
    expect(canvas().getAttribute('data-scale')).toBe('0.37');
  });

  it('fits the pages the first time, when nothing was saved', async () => {
    open({ restored: emptyFlowsView() });
    await wait(50);
    flushSync();

    expect(Number(canvas().getAttribute('data-scale'))).not.toBe(0.37);
    expect(world()).not.toContain('translate(0px,0px) scale(1)');
  });

  it('shows the devices chosen last time', async () => {
    open({ restored: saved });
    await wait(50);
    flushSync();

    expect(frame('/about::phone')).not.toBeNull();
    expect(document.querySelector('[data-testid=canvas-frame][data-key="/::phone"]')).toBeNull();
  });

  it('draws a cached picture at once, with no page loading behind it', async () => {
    adoptCache(sessionSnaps, [{ key: '/::desktop', target: '/', files: [], snap: { url: PICTURE, height: 900, capped: false, target: '/' } }]);
    open({ restored: saved });
    flushSync();

    expect(frame('/::desktop').getAttribute('data-snap')).toBe('true');
    expect(frame('/::desktop').querySelector('img.shot')?.getAttribute('src')).toBe(PICTURE);
  });

  it('draws a picture that arrives from the host after the canvas opened', async () => {
    mounted = mount(LateCacheHarness, { target: document.body });
    flushSync();
    expect(frame('/::desktop').getAttribute('data-snap')).toBe('false');

    document.querySelector<HTMLElement>('[data-testid=arrive]')!.click();
    flushSync();

    expect(frame('/::desktop').getAttribute('data-snap')).toBe('true');
    expect(frame('/::desktop').querySelector('img.shot')?.getAttribute('src')).toContain('LATE');
  });

  it('keeps the picture of another path out of the card', async () => {
    adoptCache(sessionSnaps, [{ key: '/::desktop', target: '/other', files: [], snap: { url: PICTURE, height: 900, capped: false, target: '/other' } }]);
    open({ restored: saved });
    flushSync();

    expect(frame('/::desktop').getAttribute('data-snap')).toBe('false');
  });
});

describe('the Flows canvas while it is used', () => {
  it('saves the camera once the user stops, not at every wheel tick', async () => {
    const onstate = vi.fn();
    open({ restored: saved, onstate });
    await wait(SAVE_WAIT_MS);
    onstate.mockClear();

    for (let i = 0; i < 5; i++) {
      canvas().dispatchEvent(new WheelEvent('wheel', { deltaX: 0, deltaY: 20, bubbles: true, cancelable: true }));
      flushSync();
    }
    expect(onstate).not.toHaveBeenCalled();
    await wait(SAVE_WAIT_MS);

    expect(onstate).toHaveBeenCalledTimes(1);
    expect(onstate.mock.calls[0][0].view.y).toBeLessThan(144);
  });

  it('saves no camera before the user moved it, so the next open still fits', async () => {
    const onstate = vi.fn();
    open({ restored: emptyFlowsView(), onstate });
    await wait(SAVE_WAIT_MS);

    expect(onstate.mock.calls.at(-1)?.[0].view).toBeNull();
  });

  it('saves the state when the canvas is closed before the pause is over', async () => {
    const onstate = vi.fn();
    open({ restored: saved, onstate });
    await wait(SAVE_WAIT_MS);
    onstate.mockClear();

    canvas().dispatchEvent(new WheelEvent('wheel', { deltaX: 0, deltaY: 40, bubbles: true, cancelable: true }));
    flushSync();
    unmount(mounted!);
    mounted = null;

    expect(onstate).toHaveBeenCalledTimes(1);
  });

  it('sends a new picture to be kept, after a short quiet', async () => {
    const onsnaps = vi.fn();
    sessionSnaps.set('/::desktop', { url: PICTURE, height: 900, capped: false, target: '/' });
    open({ restored: saved, onsnaps });
    await wait(SAVE_WAIT_MS);

    expect(onsnaps).toHaveBeenCalledTimes(1);
    expect(onsnaps.mock.calls[0][0][0]).toMatchObject({ key: '/::desktop', target: '/' });
  });
});
