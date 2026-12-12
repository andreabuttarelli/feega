import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { ErrorKind, watchErrors } from './site-errors.js';

type Win = ReturnType<typeof windowOf>;

function windowOf(fetchStatus = 200) {
  const win = new JSDOM('<body><img data-feega-src="src/Hero.tsx:3:5" src="/missing.png"></body>', { url: 'http://localhost:5173/start' }).window as unknown as Window & Record<string, any>;
  win.fetch = vi.fn(async () => ({ status: fetchStatus })) as unknown as typeof win.fetch;

  return win;
}

function watched(win: Win = windowOf()) {
  const changed = vi.fn();
  const errors = watchErrors(win, changed);

  return { win, errors, changed };
}

describe('watchErrors', () => {
  it('lists console errors and still prints them', () => {
    const win = windowOf();
    const printed = vi.fn();
    win.console.error = printed;
    const { errors } = watched(win);
    win.console.error('boom', { a: 1 });

    expect(errors.list()).toEqual([{ kind: ErrorKind.Console, message: 'boom {"a":1}', count: 1, src: null }]);
    expect(printed).toHaveBeenCalledWith('boom', { a: 1 });
  });

  it('counts a repeated error once', () => {
    const { win, errors } = watched();
    win.console.error('same');
    win.console.error('same');

    expect(errors.list()).toHaveLength(1);
    expect(errors.list()[0].count).toBe(2);
  });

  it('ignores the dev server chatter', () => {
    const { win, errors } = watched();
    win.console.error('[vite] failed to connect to websocket');

    expect(errors.list()).toEqual([]);
  });

  it('lists uncaught exceptions', () => {
    const { win, errors } = watched();
    win.dispatchEvent(new win.ErrorEvent('error', { message: 'x is not defined', filename: 'http://localhost:5173/src/main.js', lineno: 4 }));

    expect(errors.list()).toEqual([{ kind: ErrorKind.Exception, message: 'x is not defined (/src/main.js:4)', count: 1, src: null }]);
  });

  it('lists unhandled rejections', () => {
    const { win, errors } = watched();
    const event = new win.Event('unhandledrejection');
    Object.assign(event, { reason: new Error('nope') });
    win.dispatchEvent(event);

    expect(errors.list()[0]).toMatchObject({ kind: ErrorKind.Exception, message: 'Unhandled rejection: nope' });
  });

  it('lists a resource that failed to load with the element that asked for it', () => {
    const { win, errors } = watched();
    win.document.querySelector('img')!.dispatchEvent(new win.Event('error'));

    expect(errors.list()).toEqual([{ kind: ErrorKind.Resource, message: 'img failed to load: /missing.png', count: 1, src: 'src/Hero.tsx:3:5' }]);
  });

  it('finds an image that failed before anyone listened', () => {
    const { win, errors } = watched();
    Object.defineProperty(win.document.querySelector('img')!, 'complete', { value: true });

    expect(errors.list()).toEqual([{ kind: ErrorKind.Resource, message: 'img failed to load: /missing.png', count: 1, src: 'src/Hero.tsx:3:5' }]);
  });

  it('does not take an image that is still loading for a broken one', () => {
    const { errors } = watched();

    expect(errors.list()).toEqual([]);
  });

  it('lists a fetch that answers 4xx or 5xx', async () => {
    const { win, errors } = watched(windowOf(500));
    await win.fetch('/api/posts');

    expect(errors.list()).toEqual([{ kind: ErrorKind.Request, message: 'GET /api/posts: 500', count: 1, src: null, status: 500 }]);
  });

  it('lists a fetch that never got an answer', async () => {
    const win = windowOf();
    win.fetch = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof win.fetch;
    const { errors } = watched(win);
    await win.fetch('/api/posts', { method: 'POST' }).catch(() => undefined);

    expect(errors.list()[0]).toMatchObject({ kind: ErrorKind.Request, message: 'POST /api/posts: failed' });
  });

  it('leaves good answers and the dev tooling alone', async () => {
    const { win, errors } = watched(windowOf(404));
    await win.fetch('/node_modules/.vite/deps/a.js.map');
    await win.fetch('/@vite/client');

    expect(errors.list()).toEqual([]);
  });

  it('does not count what the checker itself asks', async () => {
    const { win, errors } = watched(windowOf(404));
    await errors.quietFetch('/gone');

    expect(errors.list()).toEqual([]);
  });

  it('tells when a new error arrives', () => {
    const { win, changed } = watched();
    win.console.error('a');
    win.console.error('a');

    expect(changed).toHaveBeenCalledTimes(1);
  });
});
