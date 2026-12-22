import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOAD_TIMEOUT_MS, MAX_SNAP_HEIGHT, SETTLE_MS, THUMB_WIDTH, capturer, liveSnap, scaleOf } from './canvas-capture';
import { PAINTED } from '../messages';
import { fullShotOf } from './canvas-shot';
import type { SnapJob } from './canvas-snaps';
import { Context } from './flow-context';
import { CALM_MS, calm } from './calm';

vi.mock('./canvas-shot', async (original) => ({ ...(await original<typeof import('./canvas-shot')>()), fullShotOf: vi.fn() }));

describe('scaleOf', () => {
  it('shrinks a desktop page to the thumbnail width', () => {
    expect(scaleOf(1440) * 1440).toBeCloseTo(THUMB_WIDTH);
  });

  it('never enlarges a narrow page', () => {
    expect(scaleOf(390)).toBe(1);
  });

  it('keeps the tallest picture under the canvas limit of the browser', () => {
    expect(MAX_SNAP_HEIGHT * scaleOf(390)).toBeLessThan(16384);
  });
});

describe('capturer', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));

  it('loads the page under the path prefix of the app, as in the browser VM preview', async () => {
    vi.useFakeTimers();
    const frame = { style: {}, src: '', setAttribute: () => undefined, addEventListener: () => undefined, remove: () => undefined };
    vi.stubGlobal('document', { createElement: () => frame, body: { appendChild: () => undefined } });
    vi.stubGlobal('console', { ...console, warn: () => undefined });
    vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });

    const done = capturer('http://localhost:4700/preview/5173/')({ target: '/about', device: { w: 390, h: 800 } } as SnapJob);
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS);
    await done;

    expect(frame.src).toBe('http://localhost:4700/preview/5173/about');
  });
});

describe('capturer in a context', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));

  it('loads a signed out card on the signed out address, apart from the signed in session', async () => {
    vi.useFakeTimers();
    const frame = { style: {}, src: '', setAttribute: () => undefined, addEventListener: () => undefined, remove: () => undefined };
    vi.stubGlobal('document', { createElement: () => frame, body: { appendChild: () => undefined } });
    vi.stubGlobal('console', { ...console, warn: () => undefined });
    vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });

    const done = capturer('http://127.0.0.1:5173/')({ target: '/pricing', device: { w: 390, h: 800 }, context: Context.SignedOut } as SnapJob);
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS);
    await done;

    expect(frame.src).toBe('http://localhost:5173/pricing');
  });
});

describe('capturer timing', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));

  it('draws the page as soon as it says it painted, without waiting the fixed settle time', async () => {
    vi.useFakeTimers();
    let onload = () => undefined as void;
    let onmessage = (_: object) => undefined as void;
    const win = {};
    const frame = { style: {}, src: '', contentWindow: win, setAttribute: () => undefined, addEventListener: (_: string, run: () => void) => (onload = run), remove: () => undefined };
    vi.stubGlobal('document', { createElement: () => frame, body: { appendChild: () => undefined } });
    vi.stubGlobal('window', { addEventListener: (_: string, run: (e: object) => void) => (onmessage = run), removeEventListener: () => undefined });
    vi.mocked(fullShotOf).mockResolvedValue({ snap: { url: 'png:fast', height: 900, capped: false } });

    const done = capturer('http://localhost:5173/')({ target: '/about', device: { w: 390, h: 800 } } as SnapJob);
    onmessage({ source: win, data: { type: PAINTED } });
    onload();
    await vi.advanceTimersByTimeAsync(SETTLE_MS / 4);

    expect(fullShotOf).toHaveBeenCalled();
    expect(await done).toMatchObject({ url: 'png:fast' });
  });
});

describe('liveSnap', () => {
  const frame = {} as HTMLIFrameElement;
  const job = { target: '/about', device: { w: 1440, h: 900 }, sources: ['src/Nav.svelte'], paths: ['/about'] } as SnapJob;

  it('draws the frame that is already on the canvas, at the thumbnail scale, with the geometry it painted at', async () => {
    const geometry = { width: 1440, height: 900, dpr: 2, scrollY: 0, scheme: 'light' as const };
    vi.mocked(fullShotOf).mockResolvedValue({ snap: { url: 'png:live', height: 900, capped: false, geometry } });

    const snap = await liveSnap(frame, job);

    expect(fullShotOf).toHaveBeenCalledWith(frame, { scale: scaleOf(1440), maxHeight: MAX_SNAP_HEIGHT, sources: ['src/Nav.svelte'], paths: ['/about'] });
    expect(snap).toMatchObject({ url: 'png:live', geometry });
  });

  it('waits for the hand to stop before it draws the page', async () => {
    vi.useFakeTimers();
    vi.mocked(fullShotOf).mockReset().mockResolvedValue({ snap: { url: 'png:live', height: 900, capped: false } });
    calm.moved();

    const done = liveSnap(frame, job);
    await vi.advanceTimersByTimeAsync(CALM_MS - 1);
    expect(fullShotOf).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(CALM_MS);
    expect(await done).toMatchObject({ url: 'png:live' });
    vi.useRealTimers();
  });

  it('gives nothing when the frame cannot be drawn', async () => {
    vi.mocked(fullShotOf).mockResolvedValue({ reason: 'the page did not answer the capture' });

    expect(await liveSnap(frame, job)).toBeNull();
  });
});
