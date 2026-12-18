import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState, ToView, type BranchView, type ViewMessage } from '../../messages';
import { IDLE, SwitchPhase } from '../tree-switch';
import { branchHost } from './branch-host';
import type { GitBranches, Outcome } from './git-branches';

const VIEW: BranchView = { state: GitState.Ready, branch: 'main', detached: null, dirty: 0, branches: [], worktrees: [], commits: [], canOpenWorktree: true };
const DONE: Outcome = { outcome: BranchOutcome.Done, text: 'Switched to feat.' };
const DIRTY: Outcome = { outcome: BranchOutcome.Dirty, text: 'Commit your 1 change first, then switch branch.' };

function rig(answer: Outcome) {
  const sent: ViewMessage[] = [];
  const reloads: string[] = [];
  const branches: GitBranches = { view: async () => VIEW, switchBranch: async () => answer, createBranch: async () => answer, checkoutCommit: async () => answer, openWorktree: async () => answer };
  const host = branchHost({ branches, post: (message) => void sent.push(message), moved: async () => void reloads.push('reload') });

  return { host, sent, reloads };
}

describe('the branch host', () => {
  it('posts the view', async () => {
    const { host, sent } = rig(DONE);

    await host.show();

    expect(sent).toEqual([{ kind: ToView.GitBranches, view: VIEW }]);
  });

  it.each(['switchBranch', 'createBranch', 'checkoutCommit'] as const)('%s tells the view what happened, refreshes it and reloads the preview', async (name) => {
    const { host, sent, reloads } = rig(DONE);

    const out = await host[name]('x');

    expect(out).toEqual(DONE);
    expect(sent.filter((m) => m.kind !== ToView.TreeSwitch)).toEqual([
      { kind: ToView.GitBranchResult, outcome: BranchOutcome.Done, text: DONE.text },
      { kind: ToView.GitBranches, view: VIEW }
    ]);
    expect(reloads).toEqual(['reload']);
  });

  it.each(['switchBranch', 'checkoutCommit'] as const)('%s refused for a dirty tree does not reload', async (name) => {
    const { host, sent, reloads } = rig(DIRTY);

    expect(await host[name]('x')).toEqual(DIRTY);
    expect(sent.find((m) => m.kind === ToView.GitBranchResult)).toEqual({ kind: ToView.GitBranchResult, outcome: BranchOutcome.Dirty, text: DIRTY.text });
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
    const branches: GitBranches = { view: async () => VIEW, switchBranch: (n) => slow(n), createBranch: (n) => slow(n), checkoutCommit: (n) => slow(n), openWorktree: (n) => slow(n) };
    const host = branchHost({ branches, post: () => undefined, moved: async () => undefined });

    await Promise.all([host.switchBranch('a'), host.switchBranch('b')]);

    expect(order).toEqual(['a:start', 'a:end', 'b:start', 'b:end']);
  });

  it('shows the move as pending from the first moment until the preview is back', async () => {
    const { host, sent } = rig(DONE);

    await host.switchBranch('x');

    expect(sent[0]).toEqual({ kind: ToView.TreeSwitch, state: { phase: SwitchPhase.Moving, run: null, error: null } });
    expect(sent.at(-1)).toEqual({ kind: ToView.TreeSwitch, state: IDLE });
  });

  it('shows the error when the reload fails instead of staying silent', async () => {
    const sent: ViewMessage[] = [];
    const branches: GitBranches = { view: async () => VIEW, switchBranch: async () => DONE, createBranch: async () => DONE, checkoutCommit: async () => DONE, openWorktree: async () => DONE };
    const host = branchHost({ branches, post: (message) => void sent.push(message), moved: async () => Promise.reject(new Error('dev server stopped')) });

    await host.switchBranch('x');

    expect(sent.at(-1)).toEqual({ kind: ToView.TreeSwitch, state: { phase: SwitchPhase.Failed, run: null, error: 'dev server stopped' } });
  });

  it('does not show a pending state for opening a worktree', async () => {
    const { host, sent } = rig(DONE);

    await host.openWorktree('/work/app');

    expect(sent.some((m) => m.kind === ToView.TreeSwitch)).toBe(false);
  });
});
