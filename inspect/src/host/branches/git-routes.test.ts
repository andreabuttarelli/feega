import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState, type BranchView } from '../../messages';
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

function rig(refuse = false) {
  const asked: string[] = [];
  const out = refuse ? { outcome: BranchOutcome.Dirty, text: 'Commit your 2 changes first, then switch branch.' } : { outcome: BranchOutcome.Done, text: 'ok' };
  const host: BranchHost = {
    show: async () => VIEW,
    switchBranch: async (name) => (asked.push(`switch ${name}`), out),
    createBranch: async (name) => (asked.push(`create ${name}`), out),
    checkoutCommit: async (sha) => (asked.push(`checkout ${sha}`), out),
    openWorktree: async (path) => (asked.push(`open ${path}`), out)
  };

  return { routes: gitRoutes(host), asked };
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
