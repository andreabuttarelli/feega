import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { DATA_PREFIX, emptyOf, installDataStates, isDataRequest } from './data-states.js';

const ORIGIN = 'http://localhost:5173';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function page(name: string, answer: () => Response = () => json(['a', 'b'])) {
  const win = new JSDOM('<body></body>', { url: `${ORIGIN}/menu`, runScripts: 'outside-only', pretendToBeVisual: true }).window as unknown as Window & { fetch: typeof fetch; __feegaData?: { hits: number } };
  win.name = name;
  const original = vi.fn(async () => answer());
  win.fetch = original as unknown as typeof fetch;

  return { win, original };
}

describe('isDataRequest', () => {
  it.each(['/api/items', '/blog/__data.json', 'https://cdn.example.com/items?page=2', '/_next/data/x/blog.json', '/blog?_rsc=abc'])('%s is data', (url) => {
    expect(isDataRequest(url, ORIGIN)).toBe(true);
  });

  it.each(['/@vite/client', '/node_modules/.vite/deps/a.js?v=1', '/src/lib/Nav.svelte', '/_app/immutable/chunks/a.js', '/logo.svg', '/fonts/a.woff2', '/style.css?x', '/.svelte-kit/generated/client/app.js', '/@fs/Users/me/a.ts'])('%s is not', (url) => {
    expect(isDataRequest(url, ORIGIN)).toBe(false);
  });
});

describe('emptyOf', () => {
  it('empties arrays at any depth and keeps the rest', () => {
    expect(emptyOf({ items: [1, 2], total: 2, page: { rows: [{ a: 1 }], n: 1 } })).toEqual({ items: [], total: 2, page: { rows: [], n: 1 } });
  });

  it('empties a list on its own', () => {
    expect(emptyOf([1, 2])).toEqual([]);
  });

  it('leaves a value with no list as it was', () => {
    expect(emptyOf({ name: 'x' })).toEqual({ name: 'x' });
  });
});

describe('installDataStates', () => {
  it('does nothing in a page that was not opened for a state', () => {
    const { win, original } = page('');

    expect(installDataStates(win)).toBe(false);
    expect(win.fetch).toBe(original);
  });

  it('never answers the data request in the loading state', async () => {
    const { win } = page(`${DATA_PREFIX}loading`);
    installDataStates(win);

    const settled = vi.fn();
    void win.fetch('/api/items').then(settled, settled);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(settled).not.toHaveBeenCalled();
    expect(win.__feegaData?.hits).toBe(1);
  });

  it('answers 500 in the error state', async () => {
    const { win, original } = page(`${DATA_PREFIX}error`);
    installDataStates(win);

    const response = await win.fetch('/api/items');

    expect(response.status).toBe(500);
    expect(original).not.toHaveBeenCalled();
    expect(win.__feegaData?.hits).toBe(1);
  });

  it('answers the real request with its lists emptied in the empty state', async () => {
    const { win } = page(`${DATA_PREFIX}empty`, () => json({ items: ['a'], total: 1 }));
    installDataStates(win);

    const response = await win.fetch('/api/items');

    expect(await response.json()).toEqual({ items: [], total: 1 });
    expect(win.__feegaData?.hits).toBe(1);
  });

  it('counts nothing when the answer has no list to empty', async () => {
    const { win } = page(`${DATA_PREFIX}empty`, () => json({ name: 'x' }));
    installDataStates(win);

    const response = await win.fetch('/api/me');

    expect(await response.json()).toEqual({ name: 'x' });
    expect(win.__feegaData?.hits).toBe(0);
  });

  it('lets scripts, styles and the dev server through', async () => {
    const { win, original } = page(`${DATA_PREFIX}error`);
    installDataStates(win);

    await win.fetch('/@vite/client');

    expect(original).toHaveBeenCalledTimes(1);
    expect(win.__feegaData?.hits).toBe(0);
  });

  it('fails an XMLHttpRequest in the error state', async () => {
    const { win } = page(`${DATA_PREFIX}error`);
    installDataStates(win);
    const xhr = new (win as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest();
    const done = new Promise<number>((resolve) => (xhr.onload = () => resolve(xhr.status)));

    xhr.open('GET', '/api/items');
    xhr.send();

    expect(await done).toBe(500);
    expect(win.__feegaData?.hits).toBe(1);
  });

  it('never finishes an XMLHttpRequest in the loading state', async () => {
    const { win } = page(`${DATA_PREFIX}loading`);
    installDataStates(win);
    const xhr = new (win as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest();
    const finished = vi.fn();
    xhr.onload = finished;
    xhr.onerror = finished;

    xhr.open('GET', '/api/items');
    xhr.send();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(finished).not.toHaveBeenCalled();
    expect(win.__feegaData?.hits).toBe(1);
  });
});
