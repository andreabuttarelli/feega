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

describe('the minimal Flows canvas', () => {
  it('shows the Add flows hint with the details on', () => {
    show({ details: true });

    expect(document.querySelector('[data-testid=flows-empty]')).not.toBeNull();
  });

  it('keeps the agent hint with the details off', () => {
    show({ details: false });

    expect(document.querySelector('[data-testid=flows-empty]')).not.toBeNull();
  });

  it('does not render sticky notes or comment pins on the Flows canvas', () => {
    const notes = [{ id: 'n1', text: 'Note', x: 10, y: 10, w: 120, h: 80, tone: 'yellow' }];
    const threads = [{ id: 't1', number: 1, card: 'flow:demo:0', x: 0.2, y: 0.3, resolved: false, author: 'a', body: 'hi', replies: [] }];
    show({ notes, threads });

    expect(document.querySelector('[data-testid=sticky-note]')).toBeNull();
    expect(document.querySelector('[data-testid=snap-pin]')).toBeNull();
  });

  it('ignores KeyN and double-click note creation on the Flows canvas', () => {
    const onnotes = vi.fn();
    show({ onnotes });

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', bubbles: true }));
    const canvas = document.querySelector('[data-testid=pages-canvas]');
    canvas?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    flushSync();

    expect(onnotes).not.toHaveBeenCalled();
  });
});
