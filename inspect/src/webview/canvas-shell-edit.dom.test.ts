import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CanvasShell from './CanvasShell.svelte';
import { liveProps } from './live-props.svelte';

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
const SETTLE_MS = 900;
const KEY = '/pricing::desktop';
const frame = { key: KEY, route: '/pricing', size: 'desktop', dynamic: false, target: '/pricing', x: 0, y: 0, width: SIDE, height: SIDE, pageHeight: SIDE };

function show() {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
  const props = liveProps({
    frames: [frame],
    bounds: { x: 0, y: 0, width: SIDE, height: SIDE },
    label: 'Pages',
    testid: 'shell',
    frameLabel: () => '',
    srcOf: () => 'http://localhost:5173/pricing',
    hitOf: () => ({ label: '', title: '', enabled: true }),
    onopen: () => undefined,
    onclose: () => undefined,
    card: createRawSnippet(() => ({ render: () => '<i></i>' })),
    editing: null as string | null
  });
  mounted = mount(CanvasShell as never, { target: document.body, props });
  flushSync();

  return props;
}

const settled = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
const hit = () => document.querySelector<HTMLElement>('[data-testid=canvas-open]')!;
const iframe = () => document.querySelector<HTMLIFrameElement>('[data-testid=canvas-frame] iframe')!;

describe('a frame whose text is being edited', () => {
  it('lets clicks through the hit overlay to the page', async () => {
    const props = show();
    await settled();
    flushSync();

    expect(hit().classList.contains('passthrough')).toBe(false);
    expect(iframe().classList.contains('editing')).toBe(false);

    props.editing = KEY;
    flushSync();

    expect(hit().classList.contains('passthrough')).toBe(true);
    expect(iframe().classList.contains('editing')).toBe(true);
  });

  it('keeps the overlay on every other frame', async () => {
    const props = show();
    await settled();
    props.editing = '/other::desktop';
    flushSync();

    expect(hit().classList.contains('passthrough')).toBe(false);
  });
});
