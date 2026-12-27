import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LateCacheHarness from './LateCacheHarness.svelte';
import StaleHarness from './StaleHarness.svelte';
import PagesCanvas from './PagesCanvas.svelte';
import { adoptCache } from './canvas-cache';
import { sessionSnaps } from './canvas-session';
import { FLOWS_VIEW_VERSION, emptyFlowsView, type FlowsViewState } from './flows-view-state';
import { ExampleKind, type PageRow } from './pages';
import { SIZES, Size } from './sizes';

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
const SETTLE_WAIT_MS = 700;
const INVALIDATE_WAIT_MS = 500;
const PAINT_WAIT_MS = 1700;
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

const saved: FlowsViewState = { v: FLOWS_VIEW_VERSION, view: { scale: 0.37, x: 60, y: 144 }, devices: { '/about': [Size.Phone] }, open: [], navOpen: [] };

describe('the Flows canvas when it is opened again', () => {
  it('lands where the user left it', async () => {
    open({ restored: saved });
    await wait(50);
    flushSync();

    expect(world()).toBe('translate3d(60px,144px,0) scale(0.37)');
    expect(canvas().getAttribute('data-scale')).toBe('0.37');
  });
});

describe('a picture that may be out of date', () => {
  const badge = () => document.querySelector('[data-testid=canvas-refreshing]');
  const captures = () => [Size.Desktop, Size.Tablet, Size.Phone].reduce((all, size) => all + document.querySelectorAll(`body > iframe[aria-hidden=true][style*="width: ${SIZES[size].width}px"]`).length, 0);

  it('is shown as it is while it matches the page and the frame', async () => {
    mounted = mount(StaleHarness, { target: document.body });
    await wait(SETTLE_WAIT_MS);
    flushSync();

    expect(frame('/::desktop').querySelector('img.shot.refreshing')).toBeNull();
    expect(badge()).toBeNull();
  });

  it('is dimmed and retaken after a source file of the page changes', async () => {
    mounted = mount(StaleHarness, { target: document.body });
    flushSync();
    await wait(SETTLE_WAIT_MS);
    flushSync();
    const before = captures();

    document.querySelector<HTMLElement>('[data-testid=edit]')!.click();
    flushSync();
    await wait(INVALIDATE_WAIT_MS);
    flushSync();

    expect(frame('/::desktop').querySelector('img.shot.refreshing')).not.toBeNull();
    expect(badge()).not.toBeNull();
    expect(captures()).toBeGreaterThan(before);
  });

  it('gives way to the open page behind it after a source file changes', async () => {
    mounted = mount(StaleHarness, { target: document.body });
    flushSync();
    await wait(SETTLE_WAIT_MS);
    flushSync();
    const page = () => frame('/::desktop').querySelector('iframe')!;
    page().dispatchEvent(new Event('load'));
    await wait(PAINT_WAIT_MS);
    flushSync();
    frame('/::phone').querySelector<HTMLElement>('[data-testid=canvas-open]')!.click();
    flushSync();
    await wait(SETTLE_WAIT_MS);
    flushSync();
    expect([page().dataset.ready, page().classList.contains('shown')]).toEqual(['true', false]);

    document.querySelector<HTMLElement>('[data-testid=edit]')!.click();
    flushSync();
    await wait(INVALIDATE_WAIT_MS);
    flushSync();

    expect(page().classList.contains('shown')).toBe(true);
    expect(document.querySelectorAll(`body > iframe[aria-hidden=true][style*="width: ${SIZES[Size.Desktop].width}px"]`)).toHaveLength(0);
  });

  it('is dimmed and retaken when it was taken at another frame size', async () => {
    mounted = mount(StaleHarness, { target: document.body, props: { stale: true } });
    await wait(SETTLE_WAIT_MS);
    flushSync();

    expect(frame('/::desktop').querySelector('img.shot.refreshing')).not.toBeNull();
    expect(captures()).toBeGreaterThan(0);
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
    open({ restored: emptyFlowsView(), onstate, base: 'http://127.0.0.1:10' });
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
