import { describe, expect, it } from 'vitest';
import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import type { Entered } from '../host/agent-runs/entry';
import { BannerAction, bannerOf } from './run-banner';

const runOf = (status: RunStatus, id = 'run-1'): RunView => ({
  id,
  chat: 'chat-1',
  agent: 'claude',
  branch: 'work',
  into: 'dev',
  prompt: 'Fix it',
  status,
  summary: '',
  plan: [],
  files: [],
  conflicts: [],
  note: null,
  pr: null
});

const enteredFor = (run: RunView): Entered => ({ run: run.id, agent: run.agent, label: run.id.slice(0, 4), following: run.status === RunStatus.Working });

describe('the working run banner', () => {
  it('is not shown while the run works in its own copy', () => {
    expect(bannerOf(runOf(RunStatus.Working), null)).toBeNull();
  });

  it('keeps the way back while looking at its copy', () => {
    const run = runOf(RunStatus.Working);

    expect(bannerOf(run, enteredFor(run))?.buttons).toEqual([{ action: BannerAction.Back, label: 'Go back' }]);
  });
});
