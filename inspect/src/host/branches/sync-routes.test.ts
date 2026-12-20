import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState, PrState, type GitView, type PrView } from '../../messages';
import { syncRoutes, type SyncHost } from './sync-routes';

const BEHIND = { state: GitState.Ready, branch: 'main', upstream: 'origin/main', ahead: 0, behind: 2 } as GitView;
const PR: PrView = { state: PrState.Conflicts, number: 7, url: 'https://github.com/ada/shop/pull/7', base: 'main', files: ['src/Hero.svelte'] };

function rig(outcome = BranchOutcome.Done) {
  const asked: string[] = [];
  const host: SyncHost = {
    sync: async () => (asked.push('sync'), BEHIND),
    update: async () => (asked.push('update'), { outcome, text: 'Updated from the remote.' }),
    pr: async () => (asked.push('pr'), PR)
  };

  return { routes: syncRoutes(host), asked };
}

const none = new URLSearchParams();

describe('the sync routes', () => {
  it('answers how far the branch is behind and ahead of the remote', async () => {
    const { routes } = rig();

    expect(await routes['/git/sync'](none, null)).toEqual({ state: GitState.Ready, branch: 'main', upstream: 'origin/main', ahead: 0, behind: 2 });
  });

  it('updates the branch from the remote and returns what happened', async () => {
    const { routes, asked } = rig();

    expect(await routes['/git/update'](none, {})).toEqual({ outcome: BranchOutcome.Done, text: 'Updated from the remote.' });
    expect(asked).toEqual(['update']);
  });

  it('returns a refused update as it is', async () => {
    expect(await rig(BranchOutcome.Failed).routes['/git/update'](none, {})).toMatchObject({ outcome: BranchOutcome.Failed });
  });

  it('lists the conflicts of the pull request of the branch', async () => {
    const { routes } = rig();

    expect(await routes['/git/pr'](none, null)).toEqual(PR);
  });
});
