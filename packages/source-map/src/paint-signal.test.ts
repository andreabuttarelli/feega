import { describe, expect, it } from 'vitest';
import { geometryOf, whenPainted } from './paint-signal.js';

const fakePage = (images: { complete: boolean }[], fontsReady: Promise<unknown>) => {
  const frames: (() => void)[] = [];
  const win = {
    document: { fonts: { ready: fontsReady }, images, readyState: 'complete' },
    requestAnimationFrame: (run: () => void) => void frames.push(run)
  };
  const flush = () => frames.splice(0).forEach((run) => run());

  return { win: win as never, flush, pending: () => frames.length };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('when a page has painted', () => {
  it('waits for fonts, then two frames', async () => {
    const page = fakePage([], Promise.resolve());
    let done = false;
    whenPainted(page.win, () => (done = true));
    await settle();

    expect(done).toBe(false);
    page.flush();
    expect(done).toBe(false);
    page.flush();
    expect(done).toBe(true);
  });

  it('does not report while fonts are still loading', async () => {
    let loaded: () => void = () => undefined;
    const page = fakePage([], new Promise<void>((resolve) => (loaded = resolve)));
    let done = false;
    whenPainted(page.win, () => (done = true));
    await settle();

    expect(page.pending()).toBe(0);
    loaded();
    await settle();
    page.flush();
    page.flush();
    expect(done).toBe(true);
  });

  it('does not report while an image is still loading', async () => {
    const image = { complete: false };
    const page = fakePage([image], Promise.resolve());
    let done = false;
    whenPainted(page.win, () => (done = true), { pollMs: 1 });
    await settle();
    page.flush();
    page.flush();
    expect(done).toBe(false);

    image.complete = true;
    await new Promise((resolve) => setTimeout(resolve, 10));
    page.flush();
    page.flush();
    expect(done).toBe(true);
  });

  it('does not wait for a lazy image below the fold, which never loads in a frame', async () => {
    const page = fakePage([{ complete: false, loading: 'lazy' } as never], Promise.resolve());
    let done = false;
    whenPainted(page.win, () => (done = true), { pollMs: 1 });
    await settle();
    page.flush();
    page.flush();

    expect(done).toBe(true);
  });
});

describe('the geometry a page paints at', () => {
  const win = (over: Record<string, unknown> = {}, dark = false) => ({ innerWidth: 1440, innerHeight: 900, devicePixelRatio: 2, scrollY: 0, matchMedia: () => ({ matches: dark }), ...over }) as never;

  it('is the size, pixel ratio, scroll and colour scheme of the window', () => {
    expect(geometryOf(win({ scrollY: 120 }, true))).toEqual({ width: 1440, height: 900, dpr: 2, scrollY: 120, scheme: 'dark' });
  });

  it('reads light when the page cannot be asked for a scheme', () => {
    expect(geometryOf(win({ matchMedia: undefined })).scheme).toBe('light');
  });
});
