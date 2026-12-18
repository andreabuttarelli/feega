import { describe, expect, it } from 'vitest';
import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import type { Entered } from '../host/agent-runs/entry';
import { BannerAction, bannerOf } from './run-banner';

const run = (status: RunStatus): RunView => ({ id: 'r1', chat: 'c1', agent: 'Codex', branch: 'b', prompt: 'p', status, summary: '', plan: [], files: [], conflicts: [], note: null, pr: null });

const inside: Entered = { run: 'r1', agent: 'Codex', label: 'r1', following: true };

describe('the run banner above the prompt', () => {
  it('shows nothing for a chat without a worktree', () => {
    expect(bannerOf(null, null)).toBeNull();
  });

  it('offers to follow a run that is working', () => {
    expect(bannerOf(run(RunStatus.Working), null)).toEqual({ text: 'Working in its own copy · Follow live', actions: [BannerAction.Follow] });
  });

  it('offers to go back while following that run', () => {
    expect(bannerOf(run(RunStatus.Working), inside)).toEqual({ text: 'Following Codex', actions: [BannerAction.Back] });
  });

  it('keeps follow and adds apply once the run is ready', () => {
    expect(bannerOf(run(RunStatus.Review), null)).toEqual({ text: 'Codex finished in its own copy', actions: [BannerAction.Follow, BannerAction.Apply] });
  });

  it('keeps back and apply when following a finished run', () => {
    expect(bannerOf(run(RunStatus.Review), { ...inside, following: false })).toEqual({ text: 'Following Codex', actions: [BannerAction.Back, BannerAction.Apply] });
  });

  it('ignores a view entered on another run', () => {
    expect(bannerOf(run(RunStatus.Working), { ...inside, run: 'other' })?.actions).toEqual([BannerAction.Follow]);
  });

  it('offers only follow when the run failed', () => {
    expect(bannerOf(run(RunStatus.Failed), null)?.actions).toEqual([BannerAction.Follow]);
  });
});
