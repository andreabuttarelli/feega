import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import type { Entered } from '../host/agent-runs/entry';
import { BannerAction, bannerOf, loadDismissedRuns, saveDismissedRuns } from './run-banner';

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

const memory = () => {
  const values = new Map<string, string>();

  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the working run banner', () => {
  it('is not shown while the run works in its own copy', () => {
    expect(bannerOf(runOf(RunStatus.Working), null)).toBeNull();
  });

  it('keeps the way back while looking at its copy', () => {
    const run = runOf(RunStatus.Working);

    expect(bannerOf(run, enteredFor(run))?.buttons).toEqual([{ action: BannerAction.Back, label: 'Go back' }]);
  });
});

describe('the finished run banner', () => {
  it('can be dismissed without taking either action', () => {
    expect(bannerOf(runOf(RunStatus.Review), null)?.dismissible).toBe(true);
  });

  it('stays dismissed for that run and returns for a new one', () => {
    const run = runOf(RunStatus.Review);
    const dismissed = new Set([run.id]);

    expect(bannerOf(run, null, dismissed)).toBeNull();
    expect(bannerOf(runOf(RunStatus.Review, 'run-2'), null, dismissed)?.text).toContain('Finished');
    expect(bannerOf(run, enteredFor(run), dismissed)?.text).toContain('You are looking at its copy');
  });

  it('does not hide a later failure of the same run', () => {
    expect(bannerOf(runOf(RunStatus.Failed), null, new Set(['run-1']))?.text).toContain('Stopped');
  });

  it('keeps what another open chat dismissed', () => {
    vi.stubGlobal('localStorage', memory());
    saveDismissedRuns(new Set(['run-1']));
    saveDismissedRuns(new Set(['run-2']));

    expect([...loadDismissedRuns()]).toEqual(['run-1', 'run-2']);
  });

  it('remembers the dismissal after a reload', () => {
    vi.stubGlobal('localStorage', memory());
    saveDismissedRuns(new Set(['run-1']));

    expect(loadDismissedRuns().has('run-1')).toBe(true);
  });
});
