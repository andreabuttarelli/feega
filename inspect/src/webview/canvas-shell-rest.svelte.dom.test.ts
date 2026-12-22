import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CanvasShell from './CanvasShell.svelte';
import { BRIDGE_READY, REST } from '../messages';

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
const frameAt = (i: number) => ({ key: `k${i}`, route: `/p${i}`, size: 'desktop', dynamic: false, target: `/p${i}`, x: i * (SIDE + 20), y: 0, width: SIDE, height: SIDE, pageHeight: SIDE });
const settle = () => new Promise((resolve) => setTimeout(resolve, 900));

const heardBy = (key: string) => {
  const win = (document.querySelector(`[data-key=${key}] iframe`) as HTMLIFrameElement).contentWindow!;
  const heard: boolean[] = [];
  win.postMessage = ((message: { type?: string; on?: boolean }) => void (message?.type === REST && heard.push(message.on!))) as never;

  return { heard, ready: () => window.dispatchEvent(new MessageEvent('message', { data: { type: BRIDGE_READY, path: '/' }, source: win })) };
};

describe('the frames a canvas owner lets rest', () => {
  it('are told to rest or wake once their page is ready, and again when the owner changes its mind', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 3000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 3000 });
    let using = $state<string | null>('k0');
    const frames = [frameAt(0), frameAt(1)];
    const card = createRawSnippet(() => ({ render: () => '<i></i>' }));
    mounted = mount(CanvasShell as never, { target: document.body, props: { frames, bounds: { x: 0, y: 0, width: 5 * (SIDE + 20), height: 4 * (SIDE + 20) }, minLiveWidth: 100, maxLoading: 5, label: 'Board', testid: 'shell', frameLabel: () => '', srcOf: (f: { target: string }) => `http://x${f.target}`, hitOf: () => ({ label: '', title: '', enabled: true }), onopen: () => undefined, onclose: () => undefined, snapshots: {}, card, rests: (key: string) => key !== using } });
    flushSync();
    await settle();
    flushSync();
    const [first, second] = [heardBy('k0'), heardBy('k1')];
    first.ready();
    second.ready();

    expect([first.heard.at(-1), second.heard.at(-1)]).toEqual([false, true]);

    using = 'k1';
    flushSync();

    expect([first.heard.at(-1), second.heard.at(-1)]).toEqual([true, false]);
  });
});
