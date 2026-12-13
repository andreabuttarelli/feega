import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchOutcome, GitState, PullDraft, PullPush, PullRoute, PullStatus, ToHost, type BranchView, type PullView } from '../messages';
import BranchMenu from './BranchMenu.svelte';
import { branch } from './branch-state.svelte';

const sent = vi.hoisted(() => [] as { kind: string; [key: string]: unknown }[]);

vi.mock('./host', () => ({ toHost: (message: { kind: string }) => void sent.push(message) }));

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

const PULL: PullView = { status: PullStatus.Ready, reason: '', branch: 'feat/hero', base: 'main', bases: ['main', 'develop'], title: 'Add hero copy', body: '- Add nav\n- Add hero copy', pushed: true, dirty: 0, warning: '', route: PullRoute.Gh, existing: null };

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  sent.length = 0;
  branch.view = VIEW;
  branch.result = null;
  branch.pull = null;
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
const type = (id: string, value: string) => {
  const field = q(id) as HTMLInputElement | HTMLTextAreaElement;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};
const open = async () => {
  q('branch-button')!.click();
  await vi.waitFor(() => expect(q('branch-popover')).not.toBeNull());
};

describe('the branch control in the top bar', () => {
  it('asks the host for the branch state when it appears', () => {
    show();

    expect(sent).toContainEqual({ kind: ToHost.GitBranches });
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

describe('a new branch that carries the changes', () => {
  it('has an explicit row that names the branch it starts from', async () => {
    show();
    await open();

    expect(q('branch-new')?.textContent).toContain('New branch from main');
  });

  it('says on the row that uncommitted changes come along', async () => {
    branch.view = { ...VIEW, dirty: 2 };
    show();
    await open();

    expect(q('branch-new')?.textContent).toContain('keeps your 2 changes');
  });

  it('asks for a name, then creates it and moves to it', async () => {
    show();
    await open();

    q('branch-new')!.click();
    flushSync();
    expect(q('branch-new-form')).not.toBeNull();
    type('branch-new-name', 'feat/footer');
    q('branch-new-submit')!.click();

    expect(sent).toContainEqual({ kind: ToHost.GitBranchFrom, name: 'feat/footer' });
  });

  it('does not send an empty name', async () => {
    show();
    await open();

    q('branch-new')!.click();
    flushSync();

    expect((q('branch-new-submit') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('moving the changes out of a dirty refusal', () => {
  const refuse = () => {
    branch.view = { ...VIEW, dirty: 2 };
    branch.result = { outcome: BranchOutcome.Dirty, text: 'Commit your 2 changes first, then switch branch.' };
  };

  it('offers a third button next to Commit first and Cancel', async () => {
    show();
    await open();
    refuse();
    flushSync();

    expect(q('branch-move')?.textContent).toBe('Move changes to a new branch');
  });

  it('prompts for a name that defaults to a suggestion and sends it', async () => {
    show();
    await open();
    refuse();
    flushSync();

    q('branch-move')!.click();
    flushSync();
    const name = q('branch-new-name') as HTMLInputElement;

    expect(name.value).toMatch(/^changes\/\d{4}-\d{2}-\d{2}$/);
    q('branch-new-submit')!.click();
    expect(sent).toContainEqual({ kind: ToHost.GitBranchFrom, name: name.value });
  });
});

describe('the pull request', () => {
  const withPull = async (pull: PullView) => {
    branch.pull = pull;
    show();
    await open();
  };

  it('asks the host for the pull request state when the popover opens', async () => {
    show();
    await open();

    expect(sent).toContainEqual({ kind: ToHost.GitPullState });
  });

  it('is a disabled row with the reason on the default branch', async () => {
    await withPull({ ...PULL, status: PullStatus.Refused, reason: 'You are on main, the default branch. Create a branch to open a pull request.' });

    expect((q('pr-row') as HTMLButtonElement).disabled).toBe(true);
    expect(q('pr-reason')?.textContent).toContain('You are on main, the default branch.');
  });

  it('is a disabled row with the reason on a remote that is not GitHub', async () => {
    await withPull({ ...PULL, status: PullStatus.Unsupported, reason: 'Pull requests from here need a GitHub remote. origin is git@gitlab.com:a/b.git.' });

    expect((q('pr-row') as HTMLButtonElement).disabled).toBe(true);
    expect(q('pr-reason')?.textContent).toContain('need a GitHub remote');
  });

  it('opens a form with the last commit as title, the commit list as body and the default base', async () => {
    await withPull(PULL);

    q('pr-row')!.click();
    flushSync();

    expect((q('pr-title') as HTMLInputElement).value).toBe('Add hero copy');
    expect((q('pr-body') as HTMLTextAreaElement).value).toBe('- Add nav\n- Add hero copy');
    expect((q('pr-base') as HTMLInputElement).value).toBe('main');
    expect(q('pr-route')?.textContent).toContain('with the GitHub CLI');
    expect(all('pr-base-option').map((el) => el.getAttribute('value'))).toEqual(['main', 'develop']);
  });

  it('sends what was typed, with the base changed and the draft toggle on', async () => {
    await withPull(PULL);
    q('pr-row')!.click();
    flushSync();

    type('pr-title', 'Hero copy');
    type('pr-base', 'develop');
    q('pr-draft')!.click();
    flushSync();
    q('pr-submit')!.click();

    expect(sent).toContainEqual({ kind: ToHost.GitPullCreate, base: 'develop', title: 'Hero copy', body: '- Add nav\n- Add hero copy', draft: PullDraft.Yes, push: PullPush.Skip });
  });

  it('says Push and create for a branch that is not on origin, and pushes', async () => {
    await withPull({ ...PULL, pushed: false });
    q('pr-row')!.click();
    flushSync();

    expect(q('pr-submit')?.textContent).toBe('Push and create');
    q('pr-submit')!.click();

    expect(sent).toContainEqual(expect.objectContaining({ kind: ToHost.GitPullCreate, push: PullPush.Push }));
  });

  it('warns that uncommitted changes are not included and offers Commit first', async () => {
    const oncommit = show();
    branch.pull = { ...PULL, dirty: 2, warning: 'Your 2 uncommitted changes are not in the pull request.' };
    await open();
    q('pr-row')!.click();
    flushSync();

    expect(q('pr-warning')?.textContent).toContain('Your 2 uncommitted changes are not in the pull request.');
    q('pr-commit-first')!.click();

    expect(oncommit).toHaveBeenCalledOnce();
  });

  it('shows no warning on a clean tree', async () => {
    await withPull(PULL);
    q('pr-row')!.click();
    flushSync();

    expect(q('pr-warning')).toBeNull();
  });

  it('does not create without a title', async () => {
    await withPull(PULL);
    q('pr-row')!.click();
    flushSync();

    type('pr-title', '  ');

    expect((q('pr-submit') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows Open PR with its number, state and checks when one is open, instead of the form', async () => {
    await withPull({ ...PULL, status: PullStatus.Existing, existing: { number: 7, url: 'https://github.com/a/b/pull/7', state: 'OPEN', draft: false, checks: { passing: 2, failing: 1, pending: 0 } } });

    expect(q('pr-row')).toBeNull();
    expect(q('pr-existing')?.textContent).toContain('Open PR #7');
    expect(q('pr-existing')?.textContent).toContain('PR #7 · Open · 2 passing · 1 failing');
    q('pr-existing')!.click();
    expect(sent).toContainEqual({ kind: ToHost.GitPullOpen, url: 'https://github.com/a/b/pull/7' });
  });

  it('shows the link of the pull request just created, with an Open action, and keeps the popover open', async () => {
    await withPull(PULL);

    branch.result = { outcome: BranchOutcome.Done, text: 'Opened pull request #9: https://github.com/a/b/pull/9', url: 'https://github.com/a/b/pull/9' };
    flushSync();

    expect(q('branch-popover')).not.toBeNull();
    expect(q('pr-created')?.textContent).toContain('https://github.com/a/b/pull/9');
    q('pr-open')!.click();
    expect(sent).toContainEqual({ kind: ToHost.GitPullOpen, url: 'https://github.com/a/b/pull/9' });
  });

  it('shows why creating failed', async () => {
    await withPull(PULL);
    q('pr-row')!.click();
    flushSync();

    branch.result = { outcome: BranchOutcome.Failed, text: 'GitHub refused it' };
    flushSync();

    expect(q('branch-problem')?.textContent).toContain('GitHub refused it');
  });

  it('keeps the popover to a single row and opens the form in a separate submenu', async () => {
    await withPull(PULL);

    expect(q('pr-submenu')).toBeNull();
    expect(q('pr-form')).toBeNull();
    q('pr-row')!.click();
    flushSync();

    expect(q('pr-submenu')).not.toBeNull();
    expect(q('pr-submenu')!.closest('[data-testid="branch-popover"]')).not.toBeNull();
    expect(q('pr-submenu')!.dataset.side).toBe('right');
  });

  it('Cancel closes only the submenu', async () => {
    await withPull(PULL);
    q('pr-row')!.click();
    flushSync();

    q('pr-cancel')!.click();
    flushSync();

    expect(q('pr-submenu')).toBeNull();
    expect(q('branch-popover')).not.toBeNull();
  });

  it('Escape closes only the submenu, then the popover', async () => {
    await withPull(PULL);
    q('pr-row')!.click();
    flushSync();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(q('pr-submenu')).toBeNull();
    expect(q('branch-popover')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(q('branch-popover')).toBeNull());
  });

  it('opens to the left when there is no room on the right', async () => {
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ right: window.innerWidth - 10, left: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) });
    await withPull(PULL);

    q('pr-row')!.click();
    flushSync();
    rect.mockRestore();

    expect(q('pr-submenu')?.dataset.side).toBe('left');
  });

  it('opens with ArrowRight on the row and closes with ArrowLeft', async () => {
    await withPull(PULL);

    q('pr-row')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    flushSync();
    expect(q('pr-submenu')).not.toBeNull();

    q('pr-draft')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    flushSync();
    expect(q('pr-submenu')).not.toBeNull();

    q('pr-submenu')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    flushSync();
    expect(q('pr-submenu')).toBeNull();
  });
});
