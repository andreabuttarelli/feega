import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState, PullDraft, PullPush, PullRoute, PullStatus, ToView, type BranchView, type PullView, type ViewMessage } from '../../messages';
import { branchHost } from './branch-host';
import type { GitBranches, Outcome } from './git-branches';
import type { PullRequests } from './pull-request';

const VIEW: BranchView = { state: GitState.Ready, branch: 'main', detached: null, dirty: 0, branches: [], worktrees: [], commits: [], canOpenWorktree: true };
const PULL: PullView = { status: PullStatus.Ready, reason: '', branch: 'feat', base: 'main', bases: ['main'], title: 'T', body: '', pushed: true, dirty: 0, warning: '', route: PullRoute.Gh, existing: null };
const DONE: Outcome = { outcome: BranchOutcome.Done, text: 'Switched to feat.' };
const DIRTY: Outcome = { outcome: BranchOutcome.Dirty, text: 'Commit your 1 change first, then switch branch.' };

function rig(answer: Outcome) {
  const sent: ViewMessage[] = [];
  const reloads: string[] = [];
  const urls: string[] = [];
  const branches: GitBranches = { view: async () => VIEW, switchBranch: async () => answer, createBranch: async () => answer, branchFromCurrent: async () => answer, checkoutCommit: async () => answer, openWorktree: async () => answer };
  const pulls: PullRequests = { view: async () => PULL, create: async () => answer };
  const host = branchHost({ branches, pulls, post: (message) => void sent.push(message), moved: async () => void reloads.push('reload'), openUrl: (url) => void urls.push(url) });

  return { host, sent, reloads, urls };
}

describe('the branch host', () => {
  it('posts the view', async () => {
    const { host, sent } = rig(DONE);

    await host.show();

    expect(sent).toEqual([{ kind: ToView.GitBranches, view: VIEW }]);
  });

  it.each(['switchBranch', 'createBranch', 'branchFromCurrent', 'checkoutCommit'] as const)('%s tells the view what happened, refreshes it and reloads the preview', async (name) => {
    const { host, sent, reloads } = rig(DONE);

    const out = await host[name]('x');

    expect(out).toEqual(DONE);
    expect(sent).toEqual([
      { kind: ToView.GitBranchResult, outcome: BranchOutcome.Done, text: DONE.text },
      { kind: ToView.GitBranches, view: VIEW }
    ]);
    expect(reloads).toEqual(['reload']);
  });

  it.each(['switchBranch', 'checkoutCommit'] as const)('%s refused for a dirty tree does not reload', async (name) => {
    const { host, sent, reloads } = rig(DIRTY);

    expect(await host[name]('x')).toEqual(DIRTY);
    expect(sent[0]).toEqual({ kind: ToView.GitBranchResult, outcome: BranchOutcome.Dirty, text: DIRTY.text });
    expect(reloads).toEqual([]);
  });

  it('opening a worktree does not reload this preview', async () => {
    const { host, reloads } = rig(DONE);

    await host.openWorktree('/work/app');

    expect(reloads).toEqual([]);
  });

  it('runs one action at a time', async () => {
    const order: string[] = [];
    const slow = async (name: string): Promise<Outcome> => (order.push(`${name}:start`), await Promise.resolve(), order.push(`${name}:end`), DONE);
    const branches: GitBranches = { view: async () => VIEW, switchBranch: (n) => slow(n), createBranch: (n) => slow(n), branchFromCurrent: (n) => slow(n), checkoutCommit: (n) => slow(n), openWorktree: (n) => slow(n) };
    const host = branchHost({ branches, pulls: { view: async () => PULL, create: async () => DONE }, post: () => undefined, moved: async () => undefined, openUrl: () => undefined });

    await Promise.all([host.switchBranch('a'), host.switchBranch('b')]);

    expect(order).toEqual(['a:start', 'a:end', 'b:start', 'b:end']);
  });

  it('posts the pull request state', async () => {
    const { host, sent } = rig(DONE);

    await host.pullState();

    expect(sent).toEqual([{ kind: ToView.GitPull, view: PULL }]);
  });

  it('creating a pull request tells the view the link, keeps the preview and refreshes the pull state', async () => {
    const created = { outcome: BranchOutcome.Done, text: 'Opened', url: 'https://github.com/a/b/pull/1' };
    const { host, sent, reloads } = rig(created);

    await host.createPull({ base: 'main', title: 'T', body: '', draft: PullDraft.No, push: PullPush.Skip });

    expect(sent[0]).toEqual({ kind: ToView.GitBranchResult, outcome: BranchOutcome.Done, text: 'Opened', url: created.url });
    expect(sent.at(-1)).toEqual({ kind: ToView.GitPull, view: PULL });
    expect(reloads).toEqual([]);
  });

  it('opens only https links', () => {
    const { host, urls } = rig(DONE);

    host.openPull('https://github.com/a/b/pull/1');
    host.openPull('file:///etc/passwd');
    host.openPull('javascript:alert(1)');

    expect(urls).toEqual(['https://github.com/a/b/pull/1']);
  });
});
