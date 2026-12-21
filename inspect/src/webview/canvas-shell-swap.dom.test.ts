import { flushSync, mount, unmount, createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CanvasShell from './CanvasShell.svelte';
import { PATIENCE_MS, type Geometry } from './canvas-geometry';
import { PAINTED } from '../messages';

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
const SETTLE_WAIT_MS = 900;
const REVEAL_MARGIN_MS = 600;
const GEOMETRY: Geometry = { width: SIDE, height: SIDE, dpr: 2, scrollY: 0, scheme: 'light' };
const frame = { key: 'k0', route: '/p0', size: 'desktop', dynamic: false, target: '/p0', x: 0, y: 0, width: SIDE, height: SIDE, pageHeight: SIDE };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function show(snapshotGeometry: Geometry | undefined, extra: object = {}) {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 1000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 1000 });
  const snapshots = { k0: { url: 'data:image/png;base64,AA', capped: false, geometry: snapshotGeometry } };
  const card = createRawSnippet(() => ({ render: () => '<i></i>' }));
  const props = { frames: [frame], bounds: { x: 0, y: 0, width: SIDE, height: SIDE }, label: 'Flows', testid: 'shell', frameLabel: () => '', srcOf: () => 'http://x/p0', hitOf: () => ({ label: '', title: '', enabled: true }), onopen: () => undefined, onclose: () => undefined, snapshots, card, ...extra };
  mounted = mount(CanvasShell as never, { target: document.body, props });
  flushSync();
}

const iframe = () => document.querySelector('iframe') as HTMLIFrameElement;

const shown = () => iframe().classList.contains('shown');

const paint = (geometry: Geometry) => window.dispatchEvent(new MessageEvent('message', { data: { type: PAINTED, geometry }, source: iframe().contentWindow }));

const open = async (snapshotGeometry: Geometry | undefined, extra: object = {}) => {
  show(snapshotGeometry, extra);
  await wait(SETTLE_WAIT_MS);
  flushSync();
};

describe('the swap from the picture to the live frame', () => {
  it('la pagina live copre la figura anche se non ha uno sfondo suo', async () => {
    await open(GEOMETRY);
    paint(GEOMETRY);
    flushSync();

    expect(shown()).toBe(true);
    expect(iframe().style.backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('happens when the frame painted at the geometry of the picture', async () => {
    await open(GEOMETRY);

    paint(GEOMETRY);
    flushSync();

    expect(shown()).toBe(true);
  });

  it('waits while the picture was taken at another geometry', async () => {
    await open({ ...GEOMETRY, dpr: 1 });

    paint(GEOMETRY);
    flushSync();

    expect(shown()).toBe(false);
  });

  it('tells the canvas what the frame painted at, so the picture can be retaken from it', async () => {
    const seen: unknown[] = [];
    await open({ ...GEOMETRY, dpr: 1 }, { onpaint: (key: string, el: HTMLIFrameElement, geometry: Geometry) => seen.push([key, el, geometry]) });

    paint(GEOMETRY);

    expect(seen).toEqual([['k0', iframe(), GEOMETRY]]);
  });

  it('happens anyway once the patience runs out, so a frame is never held back for good', async () => {
    await open({ ...GEOMETRY, dpr: 1 });

    paint(GEOMETRY);
    await wait(PATIENCE_MS + REVEAL_MARGIN_MS);
    flushSync();

    expect(shown()).toBe(true);
  });
});

describe('the rounded corners of a page frame', () => {
  it('are four small covers, so the tall page is never clipped by a rounded rectangle', async () => {
    await open(GEOMETRY);

    expect(document.querySelectorAll('.frame > .corner')).toHaveLength(4);
  });

  it('are left to the frame itself when it shows a checkerboard', async () => {
    await open(GEOMETRY, { snug: true });

    expect(document.querySelectorAll('.corner')).toHaveLength(0);
  });
});
