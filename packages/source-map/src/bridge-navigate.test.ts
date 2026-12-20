import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { installBridge } from './bridge.js';
import { NAVIGATE, NAVIGATED, PREFETCH } from './client-route.js';
import { PAINTED } from './paint-signal.js';
import { READY } from './bridge.js';

const TOLD = [READY, PAINTED, NAVIGATED];

const WAIT_MS = 2000;

function framed(mode: string) {
  const win = new JSDOM('<body><main>Pricing</main></body>', { url: 'http://localhost:5173/pricing' }).window as unknown as Window & typeof globalThis;
  const heard: { type: string; id?: number; ok?: boolean; path?: string }[] = [];
  installBridge(win, { emit: (message: (typeof heard)[number]) => heard.push(message) });
  win.document.addEventListener('click', (event) => {
    const link = (event.target as Element).closest('a');
    if (link && !event.defaultPrevented) {
      event.preventDefault();
      win.history.pushState({}, '', new URL(link.href).pathname);
    }
  });
  const parent = { postMessage: () => undefined } as unknown as Window;
  const tell = (data: object) => win.dispatchEvent(new win.MessageEvent('message', { data, source: parent }));
  tell({ type: 'feega:mode', mode });

  return { win, heard, tell };
}

const answered = (heard: { type: string; id?: number }[], id: number) =>
  new Promise<void>((resolve, reject) => {
    const started = Date.now();
    const look = () => (heard.some((m) => m.type === NAVIGATED && m.id === id) ? resolve() : Date.now() - started > WAIT_MS ? reject(new Error('no answer')) : setTimeout(look, 10));
    look();
  });

describe('navigating a page frame', () => {
  it('moves to the page through the app router even in design mode, then tells the editor the page is ready and painted', async () => {
    const { win, heard, tell } = framed('design');
    heard.length = 0;

    tell({ type: NAVIGATE, id: 1, path: '/changelog' });
    await answered(heard, 1);

    expect(win.location.pathname).toBe('/changelog');
    const told = heard.filter((m) => TOLD.includes(m.type));
    expect(told.map((m) => m.type)).toEqual(TOLD);
    expect(told[0]).toMatchObject({ path: '/changelog' });
    expect(told[2]).toMatchObject({ id: 1, ok: true, path: '/changelog' });
  });

  it('answers only the latest of two quick navigations', async () => {
    const { heard, tell } = framed('design');
    heard.length = 0;

    tell({ type: NAVIGATE, id: 1, path: '/changelog' });
    tell({ type: NAVIGATE, id: 2, path: '/download' });
    await answered(heard, 2);

    expect(heard.filter((m) => m.type === NAVIGATED)).toEqual([expect.objectContaining({ id: 2, ok: true, path: '/download' })]);
  });

  it('does not report the passing location while it steers, only the page it lands on', async () => {
    const { win, heard, tell } = framed('design');
    const locations: string[] = [];
    win.addEventListener('message', (event) => event.data?.type === 'feega:location' && locations.push(event.data.path));

    tell({ type: NAVIGATE, id: 1, path: '/changelog' });
    await answered(heard, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(locations).toEqual([]);
  });
});

describe('warming a page the editor may open next', () => {
  it('fetches the page and leaves the frame where it is', async () => {
    const { win, heard, tell } = framed('design');
    const fetched: string[] = [];
    Object.assign(win, { fetch: (path: string) => (fetched.push(path), Promise.resolve()) });
    heard.length = 0;

    tell({ type: PREFETCH, path: '/changelog' });

    expect(fetched).toEqual(['/changelog']);
    expect(win.location.pathname).toBe('/pricing');
    expect(heard.filter((m) => m.type === NAVIGATED)).toEqual([]);
  });
});
