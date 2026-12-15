import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorktreeFrame from './WorktreeFrame.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe('WorktreeFrame', () => {
  it('names the agent and the worktree, and goes back to main', () => {
    const onback = vi.fn();
    mounted = mount(WorktreeFrame, { target: document.body, props: { entered: { run: 'abc12345', agent: 'Claude Code', label: 'abc1' }, onback } });
    flushSync();

    expect(q('worktree-label')!.textContent).toContain('Claude Code · worktree abc1');
    expect(q('worktree-border')).not.toBeNull();
    q('worktree-back')!.click();
    expect(onback).toHaveBeenCalledOnce();
  });

  it('shows nothing outside a worktree', () => {
    mounted = mount(WorktreeFrame, { target: document.body, props: { entered: null, onback: vi.fn() } });
    flushSync();

    expect(q('worktree-border')).toBeNull();
    expect(q('worktree-label')).toBeNull();
  });
});
