import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CanvasShell from './CanvasShell.svelte';
import { liveProps } from './live-props.svelte';
import { BRIDGE_READY, NAVIGATE, NAVIGATED, PREFETCH } from '../messages';

vi.mock('./canvas-shot', async (original) => ({ ...(await original<typeof import('./canvas-shot')>()), stillBlank: () => false }));

const ORIGIN = 'http://localhost:5173';
const SIDE = 400;
const SETTLE_MS = 900;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const pageFrame = (route: string) => ({ key: `${route}::desktop`, route, size: 'desktop', dynamic: false, target: route, x: 0, y: 0, width: SIDE, height: SIDE, pageHeight: SIDE });

type Frame = ReturnType<typeof pageFrame>;

function show(route: string) {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 2000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 2000 });
  const card = createRawSnippet(() => ({ render: () => '<i></i>' }));
  const props = liveProps({
    frames: [pageFrame(route)],
    bounds: { x: 0, y: 0, width: SIDE, height: SIDE },
    label: 'Pages',
    testid: 'shell',
    frameLabel: () => '',
    srcOf: (f: Frame) => `${ORIGIN}${f.target}`,
    slotOf: (f: Frame) => f.size,
    hitOf: () => ({ label: '', title: '', enabled: true }),
    onopen: () => undefined,
    onclose: () => undefined,
    card,
    reload: {} as Record<string, number>,
    warm: null as string | null
  });
  mounted = mount(CanvasShell as never, { target: document.body, props });
  flushSync();

  return props;
}

const settled = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

const iframe = () => document.querySelector<HTMLIFrameElement>('[data-testid=canvas-frame] iframe');

const fromFrame = (frame: HTMLIFrameElement, data: object) => window.dispatchEvent(new MessageEvent('message', { data, source: frame.contentWindow }));

function bridged(frame: HTMLIFrameElement) {
  frame.dispatchEvent(new Event('load'));
  fromFrame(frame, { type: BRIDGE_READY, path: '/pricing' });
  const sent: { type: string; path?: string; id?: number }[] = [];
  frame.contentWindow!.postMessage = ((message: (typeof sent)[number]) => sent.push(message)) as never;

  return sent;
}

describe('switching the page a device frame shows', () => {
  it('keeps the frame and asks its app to navigate, without loading it again', async () => {
    const props = show('/pricing');
    await settled();
    flushSync();
    const frame = iframe()!;
    const sent = bridged(frame);

    props.frames = [pageFrame('/changelog')];
    flushSync();

    expect(iframe()).toBe(frame);
    expect(frame.getAttribute('src')).toBe(`${ORIGIN}/pricing`);
    expect(frame.closest('[data-testid=canvas-frame]')!.getAttribute('data-key')).toBe('/changelog::desktop');
    expect(sent).toContainEqual(expect.objectContaining({ type: NAVIGATE, path: '/changelog' }));
    expect(frame.dataset.url).toBe(`${ORIGIN}/changelog`);
  });

  it('loads the page again when the frame never heard from its bridge', async () => {
    const props = show('/pricing');
    await settled();
    flushSync();
    const frame = iframe()!;

    props.frames = [pageFrame('/changelog')];
    flushSync();
    await settled();
    flushSync();

    expect(iframe()).not.toBe(frame);
    expect(iframe()!.getAttribute('src')).toBe(`${ORIGIN}/changelog`);
  });

  it('loads the page again when the app could not navigate', async () => {
    const props = show('/pricing');
    await settled();
    flushSync();
    const frame = iframe()!;
    const sent = bridged(frame);

    props.frames = [pageFrame('/changelog')];
    flushSync();
    fromFrame(frame, { type: NAVIGATED, id: sent.find((m) => m.type === NAVIGATE)!.id, ok: false, path: '/pricing' });
    flushSync();

    expect(iframe()).not.toBe(frame);
    expect(iframe()!.getAttribute('src')).toBe(`${ORIGIN}/changelog`);
  });

  it('loads the new page, never the old one, when a navigated frame is reloaded', async () => {
    const props = show('/pricing');
    await settled();
    flushSync();
    bridged(iframe()!);

    props.frames = [pageFrame('/changelog')];
    flushSync();
    props.reload = { '/changelog::desktop': 1 };
    flushSync();

    expect(iframe()!.getAttribute('src')).toBe(`${ORIGIN}/changelog`);
  });

  it('keeps hiding a frame whose old page loads again mid-navigation, and sends it on', async () => {
    const props = show('/pricing');
    await settled();
    flushSync();
    const frame = iframe()!;
    const sent = bridged(frame);

    props.frames = [pageFrame('/changelog')];
    flushSync();
    frame.dispatchEvent(new Event('load'));
    fromFrame(frame, { type: BRIDGE_READY, path: '/pricing' });
    await settled();
    flushSync();

    expect(frame.dataset.ready).toBe('false');
    expect(sent.filter((m) => m.type === NAVIGATE)).toHaveLength(2);
  });

  it('shows a frame whose new page loaded as a whole document', async () => {
    const props = show('/pricing');
    await settled();
    flushSync();
    const frame = iframe()!;
    bridged(frame);

    props.frames = [pageFrame('/changelog')];
    flushSync();
    frame.dispatchEvent(new Event('load'));
    fromFrame(frame, { type: BRIDGE_READY, path: '/changelog' });
    flushSync();

    expect(frame.dataset.ready).toBe('true');
  });
});

describe('warming the page the editor may open next', () => {
  it('asks one live frame to fetch it and leaves the frames where they are', async () => {
    const props = show('/pricing');
    await settled();
    flushSync();
    const frame = iframe()!;
    const sent = bridged(frame);

    props.warm = '/changelog';
    flushSync();

    expect(sent.filter((m) => m.type === PREFETCH)).toEqual([expect.objectContaining({ path: '/changelog' })]);
    expect(sent.filter((m) => m.type === NAVIGATE)).toEqual([]);
    expect(iframe()).toBe(frame);
  });
});
