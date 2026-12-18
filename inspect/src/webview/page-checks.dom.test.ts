import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PagesCanvas from './PagesCanvas.svelte';
import { ExampleKind } from './pages';
import { PROBE } from './site-probe';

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

const row = (route: string) => ({ route, dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] });

describe('the page editor checks', () => {
  it('probes every page, not only the one open on the canvas', async () => {
    const rows = [row('/'), row('/about'), row('/pricing')];
    mounted = mount(PagesCanvas, { target: document.body, props: { rows, focus: '/', base: 'http://127.0.0.1:9', onopen: vi.fn(), onadd: vi.fn(), oncomment: vi.fn(), onclose: vi.fn(), changed: null } as never });
    flushSync();
    await new Promise((done) => setTimeout(done, PROBE.gapMs * 3));
    flushSync();
    const probed = [...document.querySelectorAll<HTMLElement>('[data-testid=site-probe]')].map((one) => one.dataset.route);

    expect(probed).toContain('/about');
  });
});
