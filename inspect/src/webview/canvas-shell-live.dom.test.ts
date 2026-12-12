import { flushSync, mount, unmount } from 'svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import CanvasShell from './CanvasShell.svelte';
import { LIVE_CAP } from './canvas-live';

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

const show = (frames: ReturnType<typeof frameAt>[], srcOf: (f: ReturnType<typeof frameAt>) => string | null) => {
  const snapshots = Object.fromEntries(frames.map((f) => [f.key, { url: 'data:image/png;base64,AA', capped: false }]));
  const card = createRawSnippet(() => ({ render: () => '<i></i>' }));
  const bounds = { x: 0, y: 0, width: 5 * (SIDE + 20), height: 4 * (SIDE + 20) };
  mounted = mount(CanvasShell as never, { target: document.body, props: { frames, bounds, label: 'Flows', testid: 'shell', frameLabel: () => '', srcOf, hitOf: () => ({ label: '', title: '', enabled: true }), onopen: () => undefined, onclose: () => undefined, snapshots, card } });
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
