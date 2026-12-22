import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const windows = vi.hoisted(() => [] as { destroyed: boolean }[]);

vi.mock('electron', () => ({
  BrowserWindow: class {
    destroyed = false;
    webContents = {};
    constructor() {
      windows.push(this);
    }
    loadURL() {
      return new Promise(() => undefined);
    }
    destroy() {
      this.destroyed = true;
    }
  }
}));

const { pageShot, pageShotAskOf, pageSnapAskOf } = await import('./page-shot');

const ask = { url: 'http://127.0.0.1:5173/__feega/mount?file=a.tsx&bare=1', width: 1080, height: 1350, scale: 2 };

describe('page shot ask', () => {
  it('takes a loopback page at a whole size and scale', () => {
    expect(pageShotAskOf(ask)).toMatchObject({ width: 1080, height: 1350, scale: 2 });
  });

  it('refuses a page that is not on this machine', () => {
    expect(pageShotAskOf({ ...ask, url: 'https://example.com/' })).toBeNull();
    expect(pageShotAskOf({ ...ask, url: 'file:///etc/passwd' })).toBeNull();
  });

  it('rounds a fractional size up to whole pixels', () => {
    expect(pageShotAskOf({ ...ask, width: 360.4, height: 239.2 })).toMatchObject({ width: 361, height: 240 });
  });

  it('refuses sizes and scales out of range', () => {
    expect(pageShotAskOf({ ...ask, width: 0 })).toBeNull();
    expect(pageShotAskOf({ ...ask, height: 9000 })).toBeNull();
    expect(pageShotAskOf({ ...ask, scale: 1.5 })).toBeNull();
    expect(pageShotAskOf({ ...ask, scale: 5 })).toBeNull();
  });

  it('refuses what is not an ask', () => {
    expect(pageShotAskOf(null)).toBeNull();
    expect(pageShotAskOf({ url: 5 })).toBeNull();
  });
});

const snap = { url: 'http://127.0.0.1:5173/pricing', width: 1440, height: 900, scale: 0.5, maxHeight: 15000 };

describe('page snap ask', () => {
  it('takes a loopback page with a fractional scale', () => {
    expect(pageSnapAskOf(snap)).toMatchObject({ width: 1440, height: 900, scale: 0.5, maxHeight: 15000 });
  });

  it('refuses a page that is not on this machine', () => {
    expect(pageSnapAskOf({ ...snap, url: 'https://example.com/' })).toBeNull();
  });

  it('rounds a fractional size up to whole pixels', () => {
    expect(pageShotAskOf({ ...ask, width: 360.4, height: 239.2 })).toMatchObject({ width: 361, height: 240 });
  });

  it('refuses sizes and scales out of range', () => {
    expect(pageSnapAskOf({ ...snap, scale: 0 })).toBeNull();
    expect(pageSnapAskOf({ ...snap, scale: 2 })).toBeNull();
    expect(pageSnapAskOf({ ...snap, maxHeight: 40000 })).toBeNull();
    expect(pageSnapAskOf({ ...snap, width: 0 })).toBeNull();
  });
});

const { readsOnly, oneAtATime, within } = await import('./page-shot');

describe('what a hidden picture window may do', () => {
  it('lets a page read and refuses what writes', () => {
    expect(['GET', 'HEAD', 'OPTIONS'].every(readsOnly)).toBe(true);
    expect(['POST', 'PUT', 'PATCH', 'DELETE'].some(readsOnly)).toBe(false);
  });

  it('takes one picture at a time', async () => {
    let running = 0;
    let most = 0;
    const work = async () => {
      running++;
      most = Math.max(most, running);
      await new Promise((done) => setTimeout(done, 5));
      running--;
    };
    const lane = oneAtATime();

    await Promise.all([lane(work), lane(work), lane(work)]);

    expect(most).toBe(1);
  });

  it('keeps going after a picture failed', async () => {
    const lane = oneAtATime();

    await lane(async () => Promise.reject(new Error('x'))).catch(() => null);

    expect(await lane(async () => 'next')).toBe('next');
  });

  it('gives up on a page that never finishes', async () => {
    const stuck = new Promise<string>(() => undefined);

    expect(await within(20, stuck)).toBeNull();
    expect(await within(20, Promise.resolve('done'))).toBe('done');
  });
});

describe('a page shot', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    windows.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('ends with no picture, and closes its window, when the page never loads', async () => {
    const done = pageShot(pageShotAskOf(ask)!);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(await done).toBeNull();
    expect(windows[0].destroyed).toBe(true);
  });
});
