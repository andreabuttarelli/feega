import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ BrowserWindow: class {} }));

const { pageShotAskOf, pageSnapAskOf } = await import('./page-shot');

const ask = { url: 'http://127.0.0.1:5173/__feega/mount?file=a.tsx&bare=1', width: 1080, height: 1350, scale: 2 };

describe('page shot ask', () => {
  it('takes a loopback page at a whole size and scale', () => {
    expect(pageShotAskOf(ask)).toMatchObject({ width: 1080, height: 1350, scale: 2 });
  });

  it('refuses a page that is not on this machine', () => {
    expect(pageShotAskOf({ ...ask, url: 'https://example.com/' })).toBeNull();
    expect(pageShotAskOf({ ...ask, url: 'file:///etc/passwd' })).toBeNull();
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

  it('refuses sizes and scales out of range', () => {
    expect(pageSnapAskOf({ ...snap, scale: 0 })).toBeNull();
    expect(pageSnapAskOf({ ...snap, scale: 2 })).toBeNull();
    expect(pageSnapAskOf({ ...snap, maxHeight: 40000 })).toBeNull();
    expect(pageSnapAskOf({ ...snap, width: 0 })).toBeNull();
  });
});
