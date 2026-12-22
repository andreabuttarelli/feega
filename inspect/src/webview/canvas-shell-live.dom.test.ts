import { flushSync, mount, unmount } from 'svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CanvasShell from './CanvasShell.svelte';
import { LIVE_CAP } from './canvas-live';
import { BUDGET, type Sample } from './canvas-budget';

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
const frameAt = (i: number, target: string | null) => ({ key: `k${i}`, route: `/p${i}`, size: 'desktop', dynamic: false, target, x: (i % 5) * (SIDE + 20), y: Math.floor(i / 5) * (SIDE + 20), width: SIDE, height: SIDE, pageHeight: SIDE });

const show = (frames: ReturnType<typeof frameAt>[], srcOf: (f: ReturnType<typeof frameAt>) => string | null, extra: object = {}) => {
  const snapshots = Object.fromEntries(frames.map((f) => [f.key, { url: 'data:image/png;base64,AA', capped: false }]));
  const card = createRawSnippet(() => ({ render: () => '<i></i>' }));
  const bounds = { x: 0, y: 0, width: 5 * (SIDE + 20), height: 4 * (SIDE + 20) };
  mounted = mount(CanvasShell as never, { target: document.body, props: { frames, bounds, label: 'Flows', testid: 'shell', frameLabel: () => '', srcOf, hitOf: () => ({ label: '', enabled: true }), onopen: () => undefined, onclose: () => undefined, snapshots, card, ...extra } });
  flushSync();
};

const settleView = () => new Promise((resolve) => setTimeout(resolve, 900));

const liveKeys = () => [...document.querySelectorAll('[data-testid=canvas-frame][data-live=true]')].map((el) => el.getAttribute('data-key'));

describe('a canvas drawn from snapshots', () => {
  it('still puts live frames above the pictures, capped, only for frames with a source', async () => {
    const frames = Array.from({ length: 20 }, (_, i) => frameAt(i, i < 18 ? `/p${i}` : null));
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 3000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 3000 });
    show(frames, (f) => (f.target === null ? null : `http://x${f.target}`));
    await settleView();
    flushSync();

    expect(liveKeys().length).toBeGreaterThan(0);
    expect(liveKeys().length).toBeLessThanOrEqual(LIVE_CAP);
    expect(liveKeys()).not.toContain('k18');
    expect(document.querySelectorAll('.shot').length).toBe(20);
  });
});

describe('the single view', () => {
  it('mounts its page after the canvas was panned or zoomed', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 3000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 3000 });
    show([frameAt(0, '/p0')], () => 'http://x/p0', { startView: { scale: 2, x: 40, y: 40 }, still: { scale: 1, x: 0, y: 0 }, pinned: ['k0'], liveOnly: ['k0'] });
    await settleView();
    flushSync();

    expect(liveKeys()).toEqual(['k0']);
    expect(document.querySelector('[data-testid=shell]')!.classList.contains('moving')).toBe(false);
  });
});

describe('the areas of a canvas', () => {
  it('carry no title: the browser tooltip would follow the pointer around', () => {
    const frames = [frameAt(0, '/p0')];
    show(frames, () => 'http://x/p0', { hitOf: () => ({ label: 'Select /p0', description: 'Select /p0. Double-click to edit it', enabled: true }) });

    const areas = document.querySelectorAll('[data-testid=canvas-frame] [title], [data-testid=canvas-frame][title]');
    const hit = document.querySelector('[data-testid=canvas-open]')!;

    expect([...areas].map((el) => el.getAttribute('data-testid'))).toEqual([]);
    expect(hit.getAttribute('aria-label')).toBe('Select /p0');
    expect(hit.getAttribute('aria-description')).toBe('Select /p0. Double-click to edit it');
  });
});

describe('an adaptive live budget', () => {
  const TICK_MS = 15;
  const frames = Array.from({ length: 30 }, (_, i) => frameAt(i, `/p${i}`));
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let current: Sample = { fps: 60, longTasks: 0, heapRatio: 0.2 };

  const run = async (ms: number) => {
    await wait(ms);
    flushSync();

    return liveKeys().length;
  };

  it('starts with one wave, grows wave by wave to the ceiling, and shrinks when the page struggles', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 8000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 8000 });
    current = { fps: 60, longTasks: 0, heapRatio: 0.2 };
    show(frames, (f) => `http://x${f.target}`, { adaptive: true, sampler: () => current, tickMs: TICK_MS });
    expect(liveKeys().length).toBeLessThanOrEqual(BUDGET.wave);
    expect(await run(1500)).toBe(BUDGET.ceiling);

    current = { fps: 10, longTasks: 5, heapRatio: 0.2 };

    expect(await run(1500)).toBe(BUDGET.wave);
  });
});

describe('a user gesture on the canvas', () => {
  const canvasRoot = () => document.querySelector('[data-testid=shell]') as HTMLElement;

  it('tells the owner of the camera on a wheel pan or zoom', () => {
    let gestures = 0;
    show([frameAt(0, null)], () => null, { onuser: () => (gestures += 1) });

    canvasRoot().dispatchEvent(new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true }));
    canvasRoot().dispatchEvent(new WheelEvent('wheel', { deltaY: -40, ctrlKey: true, bubbles: true, cancelable: true }));

    expect(gestures).toBe(2);
  });
});

describe('a picture being revalidated', () => {
  it('is dimmed only while its live frame is not shown over it', async () => {
    const frames = [frameAt(0, '/p0'), frameAt(1, '/p1')];
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 3000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 3000 });
    show(frames, (f) => `http://x${f.target}`, { refreshing: ['k0', 'k1'] });
    await settleView();
    flushSync();
    document.querySelector('[data-key=k0] iframe')!.dispatchEvent(new Event('load'));
    await new Promise((resolve) => setTimeout(resolve, 10));
    flushSync();

    const dimmed = (key: string) => document.querySelector(`[data-key=${key}] .shot.refreshing`) !== null;
    const badged = (key: string) => document.querySelector(`[data-key=${key}] [data-testid=canvas-refreshing]`) !== null;

    expect(document.querySelector('[data-key=k0] iframe.shown')).not.toBeNull();
    expect([dimmed('k0'), badged('k0')]).toEqual([false, false]);
    expect([dimmed('k1'), badged('k1')]).toEqual([true, true]);
  });
});

describe('a frame with no picture', () => {
  const cardOf = (key: string) => document.querySelector(`[data-key=${key}] .card`) as HTMLElement;

  it('shimmers only while its page is loading, not while it waits for room to be live', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 3000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 3000 });
    const frames = [frameAt(0, '/p0'), { ...frameAt(1, '/p1'), width: 40 }];
    show(frames, (f) => `http://x${f.target}`, { snapshots: {}, minLiveWidth: 100 });
    await settleView();
    flushSync();

    expect(cardOf('k0').dataset.state).toBe('loading');
    expect(cardOf('k1').dataset.state).toBe('waiting');
  });
});
