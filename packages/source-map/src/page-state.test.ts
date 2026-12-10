import { describe, expect, it } from 'vitest';
import { PAGE_STATE_KEY, applyPageState } from './page-state.js';
import { STATE_KEY } from './state-gates';

function page() {
  const stored = new Map<string, string>();
  let reloads = 0;
  const win = { sessionStorage: { setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) }, location: { reload: () => reloads++ } };

  return { win, stored, reloads: () => reloads };
}

describe('applyPageState', () => {
  it('uses the key the gates read', () => {
    expect(PAGE_STATE_KEY).toBe(STATE_KEY);
  });

  it('keeps the state in the page and reloads it', () => {
    const { win, stored, reloads } = page();
    applyPageState(win, 'signed-out');

    expect(stored.get(PAGE_STATE_KEY)).toBe('signed-out');
    expect(reloads()).toBe(1);
  });

  it('forgets the state on default', () => {
    const { win, stored, reloads } = page();
    applyPageState(win, 'loading');
    applyPageState(win, 'default');

    expect(stored.has(PAGE_STATE_KEY)).toBe(false);
    expect(reloads()).toBe(2);
  });
});
