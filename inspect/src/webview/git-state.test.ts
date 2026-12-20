import { describe, expect, it } from 'vitest';
import { GitAction, GitFix, PrState, ToView } from '../messages';
import { git, gitHeard } from './git-state.svelte';

describe('gitHeard', () => {
  it('keeps the fix of a failed result and ends the pending state', () => {
    git.pending = true;
    gitHeard({ kind: ToView.GitResult, action: GitAction.Push, ok: false, text: 'rejected', fix: GitFix.PullAndPush });

    expect(git.result).toEqual({ action: GitAction.Push, ok: false, text: 'rejected', fix: GitFix.PullAndPush });
    expect(git.pending).toBe(false);
  });

  it('keeps the pull request conflicts the host listed', () => {
    const view = { state: PrState.Conflicts, number: 7, url: 'https://github.com/ada/shop/pull/7', base: 'main', files: ['src/Hero.svelte'] };
    gitHeard({ kind: ToView.GitPr, view });

    expect(git.pr).toEqual(view);
  });
});
