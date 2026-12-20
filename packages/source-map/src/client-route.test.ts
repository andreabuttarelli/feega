import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { navigateTo, prefetchPath, steered } from './client-route.js';

const timing = { pollMs: 5, capMs: 100 };

const pageAt = (path: string) => new JSDOM('<body><div id="app"></div></body>', { url: `http://localhost:5173${path}` }).window as unknown as Window & typeof globalThis;

const arrived = (win: Window, path: string) => new Promise((resolve) => navigateTo(win, path, resolve, timing));

describe('navigateTo', () => {
  it('asks the Next router when the page has one', async () => {
    const win = pageAt('/pricing');
    const push = vi.fn((path: string) => win.history.pushState({}, '', path));
    Object.assign(win, { next: { router: { push } } });

    const result = await arrived(win, '/changelog');

    expect(push).toHaveBeenCalledWith('/changelog');
    expect(result).toMatchObject({ ok: true, path: '/changelog' });
  });

  it('asks the Vue router of the mounted app', async () => {
    const win = pageAt('/pricing');
    const push = vi.fn((path: string) => win.history.pushState({}, '', path));
    Object.assign(win.document.getElementById('app')!, { __vue_app__: { config: { globalProperties: { $router: { push } } } } });

    const result = await arrived(win, '/changelog');

    expect(push).toHaveBeenCalledWith('/changelog');
    expect(result).toMatchObject({ ok: true, path: '/changelog' });
  });

  it('clicks a link the app router intercepts, then removes it', async () => {
    const win = pageAt('/pricing');
    win.document.addEventListener('click', (event) => {
      const link = (event.target as Element).closest('a')!;
      event.preventDefault();
      win.history.pushState({}, '', new URL(link.href).pathname);
    });

    const result = await arrived(win, '/changelog');

    expect(result).toMatchObject({ ok: true, path: '/changelog' });
    expect(win.document.querySelectorAll('a')).toHaveLength(0);
  });

  it('gives up when the page never arrives', async () => {
    const win = pageAt('/pricing');
    win.document.addEventListener('click', (event) => event.preventDefault());

    const result = await arrived(win, '/changelog');

    expect(result).toMatchObject({ ok: false, path: '/pricing' });
  });

  it('answers only the newest of two quick navigations', async () => {
    const win = pageAt('/pricing');
    const push = vi.fn((path: string) => win.history.pushState({}, '', path));
    Object.assign(win, { next: { router: { push } } });
    const answers: unknown[] = [];

    navigateTo(win, '/changelog', (result: unknown) => answers.push(result), timing);
    await arrived(win, '/download');
    await new Promise((resolve) => setTimeout(resolve, timing.capMs * 2));

    expect(answers).toEqual([]);
  });

  it('says the page is being steered only until it arrives', async () => {
    const win = pageAt('/pricing');
    Object.assign(win, { next: { router: { push: (path: string) => setTimeout(() => win.history.pushState({}, '', path), 20) } } });

    const going = arrived(win, '/changelog');
    expect(steered(win)).toBe(true);
    await going;

    expect(steered(win)).toBe(false);
  });
});

describe('prefetchPath', () => {
  it('hovers a link the SvelteKit router preloads, then removes it', () => {
    const win = pageAt('/pricing');
    Object.assign(win, { __sveltekit_abc: {} });
    const preloaded: string[] = [];
    win.document.addEventListener('mousemove', (event) => {
      const link = (event.target as Element).closest('a[data-sveltekit-preload-code]') as HTMLAnchorElement | null;
      link && preloaded.push(new URL(link.href).pathname);
    });

    prefetchPath(win, '/changelog');

    expect(preloaded).toEqual(['/changelog']);
    expect(win.document.querySelectorAll('a')).toHaveLength(0);
  });

  it('fetches the page itself when the app has no preloading router', () => {
    const win = pageAt('/pricing');
    const fetched = vi.fn(() => Promise.resolve());
    Object.assign(win, { fetch: fetched });

    prefetchPath(win, '/changelog');

    expect(fetched).toHaveBeenCalledWith('/changelog', expect.objectContaining({ credentials: 'same-origin' }));
  });

  it('does not move the page', () => {
    const win = pageAt('/pricing');
    Object.assign(win, { fetch: () => Promise.resolve() });

    prefetchPath(win, '/changelog');

    expect(win.location.pathname).toBe('/pricing');
  });
});
