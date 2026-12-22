import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorktreeSwitcher from './WorktreeSwitcher.svelte';
import { trees } from './worktree-panel.svelte';
import type { TreeRow, TreesView } from '../messages';

const row = (branch: string, over: Partial<TreeRow> = {}): TreeRow => ({ path: `/t/${branch}`, branch, current: false, primary: false, running: false, pr: null, run: null, chats: [], ...over });

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('WorktreeSwitcher', () => {
  it('Escape closes the switcher and does not reach the canvas behind it', () => {
    const onclose = vi.fn();
    const canvas = vi.fn();
    window.addEventListener('keydown', canvas);
    mounted = mount(WorktreeSwitcher, { target: document.body, props: { onclose } });
    flushSync();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.removeEventListener('keydown', canvas);

    expect(onclose).toHaveBeenCalledTimes(1);
    expect(canvas).not.toHaveBeenCalled();
  });

  it('offers compare on every branch but the one you are on, and hands the row over', () => {
    trees.view = { state: 'ready', base: 'main', trees: [row('main', { primary: true, current: true }), row('a')], closed: [], gh: false } as unknown as TreesView;
    const onclose = vi.fn();
    const oncompare = vi.fn();
    mounted = mount(WorktreeSwitcher, { target: document.body, props: { onclose, oncompare } });
    flushSync();

    const buttons = document.querySelectorAll<HTMLButtonElement>('[data-testid=switcher-compare]');
    expect([...buttons].map((each) => each.dataset.branch)).toEqual(['a']);

    buttons[0].click();

    expect(oncompare).toHaveBeenCalledWith(expect.objectContaining({ branch: 'a' }));
    expect(onclose).toHaveBeenCalled();
    trees.view = null;
  });

  it('opens at once with a quiet loading line while git has not answered', () => {
    trees.view = null;
    mounted = mount(WorktreeSwitcher, { target: document.body, props: { onclose: vi.fn() } });
    flushSync();

    expect(document.querySelector('[data-testid=worktree-switcher]')?.textContent).toContain('Loading');
  });

  it('says plainly that git failed and retries on request', () => {
    trees.view = { state: 'not-repo', base: null, trees: [], closed: [], gh: false, peek: false } as unknown as TreesView;
    mounted = mount(WorktreeSwitcher, { target: document.body, props: { onclose: vi.fn() } });
    flushSync();

    const retry = document.querySelector<HTMLButtonElement>('[data-testid=switcher-retry]');
    expect(document.querySelector('[data-testid=switcher-problem]')).not.toBeNull();
    expect(retry).not.toBeNull();
    trees.view = null;
  });

  it('draws only the first rows of a long list and the rest on search', () => {
    const many = Array.from({ length: 600 }, (_, at) => row(`b-${at}`, { current: at === 0, primary: at === 0 }));
    trees.view = { state: 'ready', base: 'b-0', trees: many, closed: [], gh: false, peek: false } as unknown as TreesView;
    mounted = mount(WorktreeSwitcher, { target: document.body, props: { onclose: vi.fn() } });
    flushSync();

    expect(document.querySelectorAll('[data-testid=switcher-row]').length).toBeLessThan(100);
    const search = document.querySelector<HTMLInputElement>('[data-testid=switcher-search]')!;
    search.value = 'b-599';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect([...document.querySelectorAll<HTMLElement>('[data-testid=switcher-row]')].map((each) => each.dataset.branch)).toEqual(['b-599']);
    trees.view = null;
  });
});
