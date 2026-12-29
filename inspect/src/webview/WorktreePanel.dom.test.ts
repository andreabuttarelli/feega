import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { GitState, ToHost, TreeChatState } from '../messages';
import WorktreePanel from './WorktreePanel.svelte';
import { trees } from './worktree-panel.svelte';

const { toHost } = vi.hoisted(() => ({ toHost: vi.fn() }));
vi.mock('./host', async (original) => ({ ...(await original<typeof import('./host')>()), toHost }));

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

it('opens the worktree of the chat that is clicked', () => {
  const row = { current: false, primary: false, running: false, pr: null, run: null, chats: [] };
  trees.view = {
    state: GitState.Ready,
    base: 'main',
    trees: [
      { ...row, path: '/app', branch: 'main', current: true, primary: true },
      { ...row, path: '/copy', branch: 'hero', chats: [{ id: 'one', title: 'Blue hero', at: 0, state: TreeChatState.Idle }] }
    ],
    closed: [],
    gh: false,
    peek: true
  };
  mounted = mount(WorktreePanel, { target: document.body, props: { onclose: () => undefined, onchat: () => undefined } });
  flushSync();
  document.querySelector<HTMLButtonElement>('[data-testid=worktree-branch][data-branch=hero]')!.click();
  flushSync();
  toHost.mockClear();

  document.querySelector<HTMLButtonElement>('[data-testid=worktree-chat]')!.click();

  expect(toHost).toHaveBeenCalledWith({ kind: ToHost.TreeOpen, path: '/copy' });
});

it('opens the clicked chat of the current branch', () => {
  const row = { current: true, primary: true, running: false, pr: null, run: null };
  trees.view = {
    state: GitState.Ready,
    base: 'main',
    trees: [{ ...row, path: '/app', branch: 'main', chats: [{ id: 'two', title: 'Footer', at: 0, state: TreeChatState.Idle }] }],
    closed: [],
    gh: false,
    peek: true
  };
  const onchat = vi.fn();
  const onclose = vi.fn();
  mounted = mount(WorktreePanel, { target: document.body, props: { onclose, onchat } });
  flushSync();
  document.querySelector<HTMLButtonElement>('[data-testid=worktree-branch][data-branch=main]')!.click();
  flushSync();

  document.querySelector<HTMLButtonElement>('[data-testid=worktree-chat]')!.click();

  expect(onchat).toHaveBeenCalledWith('two');
  expect(onclose).toHaveBeenCalledOnce();
});
