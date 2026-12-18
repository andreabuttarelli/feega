import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchOutcome, GitState, ToHost, type BranchView } from '../messages';
import BranchMenu from './BranchMenu.svelte';
import { branch } from './branch-state.svelte';
import { BranchLabel } from './branch-view';

const sent = vi.hoisted(() => [] as { kind: string; [key: string]: unknown }[]);

vi.mock('./host', () => ({ toHost: (message: { kind: string }) => void sent.push(message), request: (message: { kind: string }) => (sent.push(message), new Promise(() => undefined)) }));

const NOW_SEC = Math.floor(Date.now() / 1000);
const VIEW: BranchView = {
  state: GitState.Ready,
  branch: 'main',
  detached: null,
  dirty: 0,
  branches: [
    { name: 'main', current: true, at: NOW_SEC },
    { name: 'feat/hero', current: false, at: NOW_SEC - 100 }
  ],
  worktrees: [
    { path: '/work/app', branch: 'main', current: true },
    { path: '/work/app-hero', branch: 'feat/hero', current: false }
  ],
  commits: [{ sha: 'aaaaaaa1111', short: 'aaaaaaa', subject: 'Fix hero', author: 'Ana', at: NOW_SEC - 300 }],
  canOpenWorktree: true
};

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  sent.length = 0;
  branch.view = VIEW;
  branch.result = null;
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (oncommit = vi.fn()) => {
  mounted = mount(BranchMenu, { target: document.body, props: { edits: 0, oncommit } });
  flushSync();

  return oncommit;
};

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const all = (id: string) => [...document.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];
const open = async () => {
  q('branch-button')!.click();
  await vi.waitFor(() => expect(q('branch-popover')).not.toBeNull());
};

describe('the branch control in the top bar', () => {
  it('asks the host for the branch state when it appears', () => {
    show();

    expect(sent).toContainEqual({ kind: ToHost.GitBranches });
  });

  it('shows only the icon when the edit menu already names the branch', () => {
    mounted = mount(BranchMenu, { target: document.body, props: { edits: 0, oncommit: vi.fn(), label: BranchLabel.IconOnly } });
    flushSync();

    expect(q('branch-name')).toBeNull();
    expect(q('branch-button')).not.toBeNull();
  });

  it('shows the current branch', () => {
    show();

    expect(q('branch-name')?.textContent).toBe('main');
    expect(q('branch-dirty')).toBeNull();
  });

  it('shows the short hash when HEAD is detached', () => {
    branch.view = { ...VIEW, branch: null, detached: 'abc1234' };
    show();

    expect(q('branch-name')?.textContent).toBe('abc1234');
    expect(q('branch-button')?.getAttribute('data-detached')).toBe('true');
  });

  it('marks uncommitted changes', () => {
    branch.view = { ...VIEW, dirty: 2 };
    show();

    expect(q('branch-dirty')).not.toBeNull();
  });

  it('is absent outside a git repository', () => {
    branch.view = { ...VIEW, state: GitState.NotRepo };
    show();

    expect(q('branch-button')).toBeNull();
  });
});

describe('the popover', () => {
  it('lists branches, worktrees and commits', async () => {
    show();
    await open();

    expect(all('branch-item').map((el) => el.dataset.branch)).toEqual(['main', 'feat/hero']);
    expect(all('worktree-item').map((el) => el.dataset.path)).toEqual(['/work/app', '/work/app-hero']);
    expect(all('commit-item')[0].textContent).toContain('Fix hero');
    expect(all('commit-item')[0].textContent).toContain('Ana · 5 min ago');
    expect(q('branch-state')?.textContent).toBe('No uncommitted changes');
  });

  it('filters branches as you type', async () => {
    show();
    await open();
    const search = q('branch-search') as HTMLInputElement;

    search.value = 'hero';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(all('branch-item').map((el) => el.dataset.branch)).toEqual(['feat/hero']);
  });

  it('switches branch on click', async () => {
    show();
    await open();

    all('branch-item')[1].click();

    expect(sent).toContainEqual({ kind: ToHost.GitSwitch, name: 'feat/hero' });
  });

  it('cannot switch to the branch it is already on', async () => {
    show();
    await open();

    expect((all('branch-item')[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers to create the typed name from the current branch', async () => {
    show();
    await open();
    const search = q('branch-search') as HTMLInputElement;
    search.value = 'fresh';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(q('branch-create')?.textContent).toContain('Create fresh from main');
    q('branch-create')!.click();

    expect(sent).toContainEqual({ kind: ToHost.GitBranchNew, name: 'fresh' });
  });

  it('opens another worktree but not the one it is in', async () => {
    show();
    await open();

    expect((all('worktree-item')[0] as HTMLButtonElement).disabled).toBe(true);
    all('worktree-item')[1].click();

    expect(sent).toContainEqual({ kind: ToHost.GitOpenWorktree, path: '/work/app-hero' });
  });

  it('cannot open a worktree where the host cannot switch folders', async () => {
    branch.view = { ...VIEW, canOpenWorktree: false };
    show();
    await open();

    expect((all('worktree-item')[1] as HTMLButtonElement).disabled).toBe(true);
  });

  it('says a commit checkout detaches HEAD, then checks it out', async () => {
    show();
    await open();

    expect(document.body.textContent).toContain('Checking out a commit detaches HEAD.');
    all('commit-item')[0].click();

    expect(sent).toContainEqual({ kind: ToHost.GitCheckoutCommit, sha: 'aaaaaaa1111' });
  });

  it('explains a detached HEAD', async () => {
    branch.view = { ...VIEW, branch: null, detached: 'abc1234' };
    show();
    await open();

    expect(q('branch-detached')?.textContent).toContain('HEAD is detached at abc1234');
  });
});

describe('a dirty refusal', () => {
  const refuse = () => {
    branch.view = { ...VIEW, dirty: 2 };
    branch.result = { outcome: BranchOutcome.Dirty, text: 'Commit your 2 changes first, then switch branch.' };
  };

  it('keeps the popover open with the reason, Commit first and Cancel', async () => {
    show();
    await open();
    refuse();
    flushSync();

    expect(q('branch-popover')).not.toBeNull();
    expect(q('branch-refused')?.textContent).toContain('Commit your 2 changes first, then switch branch.');
    expect(q('branch-commit-first')).not.toBeNull();
    expect(q('branch-cancel')).not.toBeNull();
  });

  it('Commit first goes to the Changes commit flow and closes the popover', async () => {
    const oncommit = show();
    await open();
    refuse();
    flushSync();

    q('branch-commit-first')!.click();

    expect(oncommit).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(q('branch-popover')).toBeNull());
  });

  it('Cancel dismisses the refusal and keeps the branch', async () => {
    show();
    await open();
    refuse();
    flushSync();

    q('branch-cancel')!.click();
    flushSync();

    expect(q('branch-refused')).toBeNull();
    expect(q('branch-name')?.textContent).toBe('main');
  });

  it('shows what git said when a switch fails', async () => {
    show();
    await open();
    branch.result = { outcome: BranchOutcome.Failed, text: "'feat/hero' is already used by worktree" };
    flushSync();

    expect(q('branch-problem')?.textContent).toContain('already used by worktree');
  });

  it('closes after a switch went through', async () => {
    show();
    await open();

    branch.result = { outcome: BranchOutcome.Done, text: 'Switched to feat/hero.' };
    await vi.waitFor(() => expect(q('branch-popover')).toBeNull());
  });
});
