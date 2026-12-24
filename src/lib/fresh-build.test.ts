import { describe, expect, it, vi } from 'vitest';
import { Moment, freshBuild, mayReload } from './fresh-build';

const kept = () => {
  const map = new Map<string, string>();

  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
};

const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

describe('a page from an older build', () => {
  it('reloads, and holds the page back while it does', async () => {
    const reload = vi.fn();

    expect(await freshBuild({ check: async () => true, running: 'a', storage: kept(), reload })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads once: the same old build after that goes on', async () => {
    const reload = vi.fn();
    const deps = { check: async () => true, running: 'a', storage: kept(), reload };
    await freshBuild(deps);

    expect(await freshBuild(deps)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads again for the next build', async () => {
    const reload = vi.fn();
    const storage = kept();
    await freshBuild({ check: async () => true, running: 'a', storage, reload });
    await freshBuild({ check: async () => true, running: 'b', storage, reload });

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('never reloads when it cannot remember that it did', async () => {
    const reload = vi.fn();

    expect(await freshBuild({ check: async () => true, running: 'a', storage: blocked, reload })).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it('goes on when the build is the newest, or the check does not answer', async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    const slow = freshBuild({ check: () => new Promise(() => undefined), running: 'a', storage: kept(), reload });
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await slow).toBe(true);
    expect(await freshBuild({ check: async () => false, running: 'a', storage: kept(), reload })).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('when a page may reload', () => {
  it('at the start, on every app page', () => {
    ['/app', '/app/sandbox/x', '/app/p/ada--site', '/s/x', '/studio/shop'].forEach((path) => expect(mayReload({ path, moment: Moment.Start, touched: false })).toBe(true));
    expect(mayReload({ path: '/login', moment: Moment.Start, touched: false })).toBe(false);
  });

  it('on coming back, never after something was typed', () => {
    expect(mayReload({ path: '/app/sandbox/x', moment: Moment.Back, touched: false })).toBe(true);
    expect(mayReload({ path: '/app/sandbox/x', moment: Moment.Back, touched: true })).toBe(false);
  });

  it('on coming back, never where work lives inside the page', () => {
    expect(mayReload({ path: '/app/p/ada--site', moment: Moment.Back, touched: false })).toBe(false);
    expect(mayReload({ path: '/studio/shop', moment: Moment.Back, touched: false })).toBe(false);
  });
});
