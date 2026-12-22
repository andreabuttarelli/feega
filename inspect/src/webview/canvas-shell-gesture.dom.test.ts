import { flushSync, mount, unmount, createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CanvasShell from './CanvasShell.svelte';

vi.mock('./canvas-shot', async (original) => ({ ...(await original<typeof import('./canvas-shot')>()), stillBlank: () => false }));

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = FakeObserver as never;

const SIDE = 400;
const COLUMNS = 5;
const TICKS = 40;
const frameAt = (i: number) => ({ key: `k${i}`, route: `/p${i}`, size: 'desktop', dynamic: false, target: `/p${i}`, x: (i % COLUMNS) * (SIDE + 20), y: Math.floor(i / COLUMNS) * (SIDE + 20), width: SIDE, height: SIDE, pageHeight: SIDE });

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => setTimeout(() => run(performance.now()), 0) as unknown as number);
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 1600 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 1000 });
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const show = () => {
  const frames = Array.from({ length: 10 }, (_, i) => frameAt(i));
  const snapshots = Object.fromEntries(frames.map((f) => [f.key, { url: 'data:image/png;base64,AA', capped: false }]));
  const card = createRawSnippet(() => ({ render: () => '<i></i>' }));
  const bounds = { x: 0, y: 0, width: COLUMNS * (SIDE + 20), height: 2 * (SIDE + 20) };
  mounted = mount(CanvasShell as never, { target: document.body, props: { frames, bounds, label: 'Flows', testid: 'shell', frameLabel: () => '', srcOf: (f: { target: string }) => `http://x${f.target}`, hitOf: () => ({ label: '', title: '', enabled: true }), onopen: () => undefined, onclose: () => undefined, snapshots, card } });
  flushSync();
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const withoutTransform = (style: string) => style.replace(/transform:[^;]*;?/, '');

describe('a pan gesture on the canvas', () => {
  it('writes only the transform of the world, once per tick', async () => {
    show();
    await wait(1200);
    flushSync();
    const canvas = document.querySelector<HTMLElement>('[data-testid=shell]')!;
    const world = canvas.querySelector<HTMLElement>('.world')!;
    const before = withoutTransform(world.getAttribute('style') ?? '');
    const writes: MutationRecord[] = [];
    const watcher = new MutationObserver((records) => writes.push(...records));
    watcher.observe(document.body, { attributes: true, childList: true, characterData: true, subtree: true });

    for (let i = 0; i < TICKS; i++) {
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaX: 3, deltaY: 12, bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
      await wait(4);
    }
    await wait(20);
    writes.push(...watcher.takeRecords());
    watcher.disconnect();

    const toggles = writes.filter((record) => record.target === canvas && record.attributeName === 'class');
    const elsewhere = writes.filter((record) => record.target !== world && !toggles.includes(record)).map((record) => `${record.type}:${(record.target as HTMLElement).className ?? ''}:${record.attributeName ?? ''}`);
    expect(elsewhere, 'nothing but the world is written during a pan').toEqual([]);
    expect(toggles.length, 'the canvas flips its moving class once when the pan starts').toBeLessThanOrEqual(1);
    expect(writes.length - toggles.length, 'one write per tick at most').toBeLessThanOrEqual(TICKS);
    expect(writes.length).toBeGreaterThan(0);
    expect(withoutTransform(world.getAttribute('style') ?? ''), 'a pan leaves the zoom variables alone').toBe(before);
  });
});
