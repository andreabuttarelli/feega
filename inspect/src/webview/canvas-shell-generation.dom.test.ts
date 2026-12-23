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
const SAME_ADDRESS = 'http://127.0.0.1:24100/pricing';
const frame = { key: '/pricing::full', route: '/pricing', size: 'full', dynamic: false, target: '/pricing', x: 0, y: 0, width: SIDE, height: SIDE, pageHeight: SIDE };
const iframe = () => document.querySelector<HTMLIFrameElement>('[data-testid=canvas-frame] iframe');

describe('a preview server that restarts on the same address', () => {
  it('makes every live frame load again', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
    const props = liveProps({
      frames: [frame],
      bounds: { x: 0, y: 0, width: SIDE, height: SIDE },
      label: 'Pages',
      testid: 'shell',
      frameLabel: () => '',
      srcOf: () => SAME_ADDRESS,
      hitOf: () => ({ label: '', description: '', enabled: true }),
      onclose: () => undefined,
      card: createRawSnippet(() => ({ render: () => '<i></i>' })),
      generation: 1
    });
    mounted = mount(CanvasShell as never, { target: document.body, props });
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    flushSync();
    const before = iframe();
    expect(before).not.toBeNull();

    props.generation = 2;
    flushSync();

    expect(iframe()).not.toBeNull();
    expect(iframe()).not.toBe(before);
  });
});
