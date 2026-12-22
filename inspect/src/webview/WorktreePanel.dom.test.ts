import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClosedReason, GitState, type TreesView } from '../messages';
import WorktreePanel from './WorktreePanel.svelte';
import { trees } from './worktree-panel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  trees.view = null;
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('WorktreePanel', () => {
  it('Escape closes the panel and does not reach the canvas behind it', () => {
    const onclose = vi.fn();
    const canvas = vi.fn();
    window.addEventListener('keydown', canvas);
    mounted = mount(WorktreePanel, { target: document.body, props: { onclose } });
    flushSync();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.removeEventListener('keydown', canvas);

    expect(onclose).toHaveBeenCalledTimes(1);
    expect(canvas).not.toHaveBeenCalled();
  });

  it('draws outline rows until the first answer arrives', () => {
    mounted = mount(WorktreePanel, { target: document.body, props: { onclose: vi.fn() } });
    flushSync();

    expect(document.querySelectorAll('[data-testid="worktree-skeleton"]').length).toBeGreaterThan(0);
  });

  it('keeps the last answer on screen and draws no outline rows', () => {
    const view: TreesView = { state: GitState.Ready, base: 'main', trees: [], closed: [], gh: false, peek: false };
    trees.view = view;
    mounted = mount(WorktreePanel, { target: document.body, props: { onclose: vi.fn() } });
    flushSync();

    expect(document.querySelectorAll('[data-testid="worktree-skeleton"]')).toHaveLength(0);
  });

  it('draws only the closed rows in view out of eight hundred', () => {
    const closed = Array.from({ length: 800 }, (_, i) => ({ name: `old-${i}`, reason: ClosedReason.Merged }));
    trees.view = { state: GitState.Ready, base: 'main', trees: [], closed, gh: false, peek: false };
    mounted = mount(WorktreePanel, { target: document.body, props: { onclose: vi.fn() } });
    flushSync();
    (document.querySelector('[data-testid="worktree-closed"]') as HTMLButtonElement).click();
    flushSync();

    expect(document.querySelectorAll('[data-testid="worktree-closed-row"]').length).toBeLessThan(100);
  });
});
