import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PagesCanvas from './PagesCanvas.svelte';
import { ExampleKind } from './pages';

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

const show = (extra: Record<string, unknown> = {}) => {
  const rows = [{ route: '/', dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] }];
  mounted = mount(PagesCanvas, { target: document.body, props: { rows, base: 'http://127.0.0.1:9', onopen: vi.fn(), onadd: vi.fn(), oncomment: vi.fn(), onclose: vi.fn(), changed: null, ...extra } as never });
  flushSync();
};

const toggle = () => document.querySelector('[data-testid=canvas-details]') as HTMLButtonElement | null;

describe('the minimal Flows canvas', () => {
  it('shows the Add flows hint with the details on', () => {
    show({ details: true });

    expect(document.querySelector('[data-testid=flows-empty]')).not.toBeNull();
  });

  it('hides the Add flows hint with the details off', () => {
    show({ details: false });

    expect(document.querySelector('[data-testid=flows-empty]')).toBeNull();
  });

  it('offers one toggle that asks to show the details', () => {
    const ondetails = vi.fn();
    show({ details: false, ondetails });

    toggle()!.click();

    expect(toggle()!.getAttribute('aria-pressed')).toBe('false');
    expect(ondetails).toHaveBeenCalledWith(true);
  });
});
