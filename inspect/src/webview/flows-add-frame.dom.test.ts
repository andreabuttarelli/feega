import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PagesCanvas from './PagesCanvas.svelte';
import { sessionSnaps } from './canvas-session';
import { ExampleKind, type PageRow } from './pages';
import { variantKey } from './flow-boxes';
import type { VariantsView } from '../host/page-variants';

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

const rows: PageRow[] = [
  { route: '/', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] },
  { route: '/about', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] }
];

const open = (props: object = {}) => {
  mounted = mount(PagesCanvas as never, { target: document.body, props: { rows, base: 'http://127.0.0.1:9', onopen: () => undefined, onadd: () => undefined, oncomment: () => undefined, onclose: () => undefined, changed: null, ...props } });
  flushSync();
};

const frames = () => [...document.querySelectorAll<HTMLElement>('[data-testid=canvas-frame]')];
const places = () => Object.fromEntries(frames().map((f) => [f.dataset.key, f.style.left + f.style.top]));
const click = (selector: string) => {
  document.querySelector<HTMLElement>(selector)!.click();
  flushSync();
};
const select = (key: string) => click(`[data-testid=canvas-frame][data-key="${key}"] [data-testid=canvas-open]`);
const addFrom = (key: string, item: string) => {
  select(key);
  click('[data-testid=frame-plus]');
  click(`[data-testid=frame-menu-${item}]`);
};

describe('adding a frame next to a page', () => {
  it('moves no existing frame', () => {
    open();
    const before = places();

    addFrom('/about::desktop', 'tablet');

    const after = places();
    expect(Object.keys(after).length).toBe(Object.keys(before).length + 1);
    for (const key of Object.keys(before)) {
      expect(after[key]).toBe(before[key]);
    }
  });

  it('adds a new frame each time, not a change to the one added before', () => {
    open();
    const count = frames().length;

    addFrom('/about::desktop', 'tablet');
    addFrom('/about::desktop', 'phone');
    addFrom('/about::desktop', 'phone');

    const added = frames().filter((f) => f.dataset.key!.includes('::device-'));
    expect(frames().length).toBe(count + 3);
    expect(added.map((f) => f.style.width)).toEqual(['768px', '390px', '390px']);
    expect(new Set(added.map((f) => f.style.left)).size).toBe(3);
  });
});

describe('editing a variant frame', () => {
  const variant = { id: 'variant-a', name: 'Variant A', routes: ['/about'], files: 0, components: 0, url: null, shared: false, page: { files: [], pattern: '', params: [], value: false } };
  const view: VariantsView = { rows: [variant], active: null, supported: true };

  it('uses the copy, never the original page', () => {
    const key = variantKey('/about', variant.id);
    const onvariant = vi.fn();
    const onopen = vi.fn();
    open({ pageVariants: view, onvariant, onopen, layout: { v: 1, boxes: { [key]: { x: 5000, y: 0, w: 1440, h: 900 } }, devices: {}, hidden: [], copies: [key], full: [] } });

    select(key);
    click('[data-testid=frame-edit]');

    expect(onvariant).toHaveBeenCalledWith('variant-a', '/about');
    expect(onopen).toHaveBeenCalled();
  });

  it('asks the host for a variant and puts the frame in once it exists', () => {
    const onnewvariant = vi.fn();
    open({ pageVariants: { ...view, rows: [] }, onnewvariant });

    addFrom('/about::desktop', 'variant');

    expect(onnewvariant).toHaveBeenCalledWith('Variant A', '/about');
  });
});
