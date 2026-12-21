import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runnerOf } from '../git-runner';
import type { Proposal } from '../proposals/proposal';
import { scan } from '../signals/scan';
import { SignalKind } from '../signals/signal';
import { projectFacts } from '../signals/signal-facts';
import { loadSignals } from '../signals/signal-store';
import { DEFAULTS } from '../wake/settings';
import type { Job, WakePorts } from '../wake/wake';
import { dispatcher } from './dispatch';
import { Stance, TriggerKind, type Routine } from './routine';
import { runRoutine } from './run';
import { appendRun, loadRoutines, loadRuns, saveRoutine } from './store';

const git = (root: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root });

function project() {
  const root = mkdtempSync(join(tmpdir(), 'dispatch-'));
  git(root, 'init', '-q');
  writeFileSync(join(root, 'a.txt'), '1');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'one');
  const jobs: Job[] = [];
  const saved: Proposal[] = [];
  const wake = {
    project: 'app',
    lock: { take: async () => true, free: async () => undefined },
    server: { start: async () => () => undefined },
    variants: { create: async () => 'v1', changed: async () => true, discard: async () => undefined },
    tree: async () => 'clean',
    agent: { run: async (job: Job) => (jobs.push(job), 'Fixed the commit regression.') },
    run: { set: async () => undefined },
    save: async (proposal: Proposal) => void saved.push(proposal),
    now: () => new Date().toISOString(),
    newId: () => 'p1',
    settings: { load: async () => DEFAULTS, save: async () => undefined }
  } as unknown as WakePorts;
  const ports = { wake, ask: async () => undefined, now: Date.now, runs: { load: (id: string) => loadRuns(root, id), append: (id: string, run: Parameters<typeof appendRun>[2]) => appendRun(root, id, run) } };
  const dispatch = dispatcher({ load: () => loadRoutines(root), run: (routine, event) => runRoutine(ports, routine, event, Stance.Direct), now: Date.now });
  const sweep = () => scan(root, (baseline) => projectFacts({ root, routes: async () => ['/'], git: runnerOf('git'), now: Date.now }, baseline), (requests) => dispatch.signals(requests));
  const commit = () => {
    writeFileSync(join(root, 'b.txt'), '2');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'two');
  };

  return { root, jobs, saved, sweep, commit };
}

const watching = (patch: Partial<Routine> = {}): Routine => ({ id: 'on-commit', name: 'On commit', enabled: true, trigger: { kind: TriggerKind.Signal, signal: SignalKind.NewCommits }, agent: 'developer', prompt: 'Check the new commit.', scope: ['/'], limits: { runsPerDay: 3, tokensPerDay: 1000 }, ...patch });

describe('a signal crossing its threshold', () => {
  it('starts the agent of the routine that watches it, and the request is not left for the wake job', async () => {
    const { root, jobs, saved, sweep, commit } = project();
    await saveRoutine(root, watching());
    await sweep();
    commit();

    await sweep();

    expect(jobs.map((job) => job.request.agent)).toEqual(['developer']);
    expect(jobs[0].brief?.context).toContain('new-commits');
    expect(saved.map((p) => p.state)).toEqual(['ready']);
    expect((await loadSignals(root)).pending).toEqual([]);
    expect((await loadRuns(root, 'on-commit')).map((run) => run.outcome)).toEqual(['proposed']);
  });

  it('starts nothing for a routine that is off, and leaves the request for the wake job', async () => {
    const { root, jobs, sweep, commit } = project();
    await saveRoutine(root, watching({ enabled: false }));
    await sweep();
    commit();

    await sweep();

    expect(jobs).toEqual([]);
    expect((await loadSignals(root)).pending).toHaveLength(1);
  });

  it('starts it once for the same crossing', async () => {
    const { root, jobs, sweep, commit } = project();
    await saveRoutine(root, watching());
    await sweep();
    commit();

    await sweep();
    await sweep();

    expect(jobs).toHaveLength(1);
  });
});
