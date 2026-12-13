import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState, PullDraft, PullPush, PullRoute, PullStatus, type BranchView, type PullForm, type PullView } from '../../messages';
import type { BranchHost } from './branch-host';
import { gitRoutes } from './git-routes';

const VIEW: BranchView = {
  state: GitState.Ready,
  branch: 'main',
  detached: null,
  dirty: 2,
  branches: [{ name: 'main', current: true, at: 1 }],
  worktrees: [{ path: '/work/app', branch: 'main', current: true }],
  commits: [{ sha: 'aaaaaaa1', short: 'aaaaaaa', subject: 'Fix', author: 'Ana', at: 1 }],
  canOpenWorktree: true
};

const PULL: PullView = { status: PullStatus.Ready, reason: '', branch: 'feat', base: 'main', bases: ['main'], title: 'T', body: '', pushed: true, dirty: 0, warning: '', route: PullRoute.Gh, existing: null };

function rig(refuse = false) {
  const asked: string[] = [];
  const forms: PullForm[] = [];
  const out = refuse ? { outcome: BranchOutcome.Dirty, text: 'Commit your 2 changes first, then switch branch.' } : { outcome: BranchOutcome.Done, text: 'ok' };
  const host: BranchHost = {
    show: async () => VIEW,
    switchBranch: async (name) => (asked.push(`switch ${name}`), out),
    createBranch: async (name) => (asked.push(`create ${name}`), out),
    checkoutCommit: async (sha) => (asked.push(`checkout ${sha}`), out),
    openWorktree: async (path) => (asked.push(`open ${path}`), out),
    branchFromCurrent: async (name) => (asked.push(`from-current ${name}`), out),
    pullState: async () => PULL,
    createPull: async (form) => (forms.push(form), out),
    openPull: () => undefined
  };

  return { routes: gitRoutes(host), asked, forms };
}

const none = new URLSearchParams();

describe('the git routes', () => {
  it('answers status with the dirty count and whether the tree is clean', async () => {
    expect(await rig().routes['/git/status'](none, null)).toEqual({ state: GitState.Ready, branch: 'main', detached: null, dirty: 2, clean: false });
  });

  it('lists branches, worktrees and commits', async () => {
    const { routes } = rig();

    expect(await routes['/git/branches'](none, null)).toEqual({ branch: 'main', detached: null, branches: VIEW.branches });
    expect(await routes['/git/worktrees'](none, null)).toEqual({ worktrees: VIEW.worktrees });
    expect(await routes['/git/commits'](none, null)).toEqual({ commits: VIEW.commits });
  });

  it('passes each write to the host and returns its outcome, refusal included', async () => {
    const { routes, asked } = rig(true);

    const out = await routes['/git/switch'](none, { name: 'feat' });
    await routes['/git/branch/create'](none, { name: 'fresh' });
    await routes['/git/checkout'](none, { sha: 'aaaaaaa1' });
    await routes['/git/worktree/open'](none, { path: '/work/app-hero' });

    expect(out).toEqual({ outcome: BranchOutcome.Dirty, text: 'Commit your 2 changes first, then switch branch.' });
    expect(asked).toEqual(['switch feat', 'create fresh', 'checkout aaaaaaa1', 'open /work/app-hero']);
  });

  it('moves the changes to a new branch', async () => {
    const { routes, asked } = rig();

    await routes['/git/branch/from-current'](none, { name: 'wip/hero' });

    expect(asked).toEqual(['from-current wip/hero']);
  });

  it('answers the pull request state', async () => {
    expect(await rig().routes['/git/pr'](none, null)).toEqual(PULL);
  });

  it('creates a pull request from the fields sent, draft and push only when true', async () => {
    const { routes, forms } = rig();

    await routes['/git/pr/create'](none, { title: 'T', body: 'B', base: 'develop', draft: true, push: true });
    await routes['/git/pr/create'](none, { title: 'T' });

    expect(forms).toEqual([
      { base: 'develop', title: 'T', body: 'B', draft: PullDraft.Yes, push: PullPush.Push },
      { base: '', title: 'T', body: '', draft: PullDraft.No, push: PullPush.Skip }
    ]);
  });

  it('fills the title and body from the commits when the agent sends none', async () => {
    const { routes, forms } = rig();

    await routes['/git/pr/create'](none, {});

    expect(forms).toEqual([{ base: '', title: 'T', body: '', draft: PullDraft.No, push: PullPush.Skip }]);
  });

  it('refuses a write without its argument', async () => {
    const { routes, asked } = rig();

    expect(await routes['/git/switch'](none, {})).toEqual({ outcome: BranchOutcome.Failed, text: 'Send a name.' });
    expect(await routes['/git/checkout'](none, null)).toEqual({ outcome: BranchOutcome.Failed, text: 'Send a sha.' });
    expect(asked).toEqual([]);
  });

  it('has no route that deletes or forces', () => {
    expect(Object.keys(rig().routes).filter((path) => /delete|remove|force|reset|stash/.test(path))).toEqual([]);
  });
});
