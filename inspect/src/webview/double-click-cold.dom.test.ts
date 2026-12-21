import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PagesCanvas from './PagesCanvas.svelte';
import { ExampleKind } from './pages';
import { BRIDGE_READY, INSPECT, INSPECT_RESULT } from '../messages';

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

const BASE = 'http://127.0.0.1:9';
const SETTLE_MS = 400;
const TITLE = { source: { file: 'src/routes/+page.svelte', line: 3, col: 3 }, component: null, html: '<h1>', rect: { x: 10, y: 10, width: 100, height: 20 }, styles: {}, classes: '', rem: 16, viewport: 1280, ownText: true, inlineText: true, elements: 1, name: 'h1', parentWidth: 800, instances: 1, instanceIndex: 0, usage: null, classCount: 0, ancestors: [] };

const row = (route: string) => ({ route, dynamic: false, current: false, kind: ExampleKind.Found, notFound: null, examples: [] });

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const iframe = () => document.querySelector<HTMLIFrameElement>('[data-testid=pages-canvas] [data-key] iframe');

function answerInspects(frame: HTMLIFrameElement) {
  frame.contentWindow!.postMessage = ((message: { type: string; id?: number }) => {
    if (message.type !== INSPECT) {
      return;
    }
    setTimeout(() => window.dispatchEvent(new MessageEvent('message', { data: { type: INSPECT_RESULT, id: message.id, result: TITLE }, source: frame.contentWindow })));
  }) as never;
}

function becomeReady(frame: HTMLIFrameElement) {
  frame.dispatchEvent(new Event('load'));
  window.dispatchEvent(new MessageEvent('message', { data: { type: BRIDGE_READY, path: '/' }, source: frame.contentWindow }));
}

describe('a double click on a frame that is not live yet', () => {
  it('wakes the frame and still starts the edit', async () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
    const onedit = vi.fn();
    mounted = mount(PagesCanvas, { target: document.body, props: { rows: [row('/')], focus: '/', base: BASE, onedit, onopen: vi.fn(), onadd: vi.fn(), oncomment: vi.fn(), onclose: vi.fn(), changed: null } as never });
    flushSync();
    await wait(SETTLE_MS);
    flushSync();

    const hit = document.querySelector<HTMLElement>('[data-testid=pages-canvas] [data-testid=canvas-open]');
    expect(hit).not.toBeNull();
    hit!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: 50, clientY: 50 }));
    flushSync();
    await wait(SETTLE_MS);
    flushSync();
    const frame = iframe();
    expect(frame).not.toBeNull();
    answerInspects(frame!);
    becomeReady(frame!);
    await wait(SETTLE_MS);

    expect(onedit).toHaveBeenCalledTimes(1);
  });
});
