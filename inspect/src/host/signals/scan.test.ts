import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runnerOf } from '../git-runner';
import { scan } from './scan';
import { FlowState, SignalKind } from './signal';
import { loadSignals } from './signal-store';
import { recordReading } from './readings';
import { projectFacts } from './signal-facts';

const git = (root: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root });

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'signals-'));
  git(root, 'init', '-q');
  writeFileSync(join(root, 'a.txt'), '1');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'one');
  let routes = ['/'];
  const run = () => scan(root, (baseline) => projectFacts({ root, routes: async () => routes, git: runnerOf('git'), now: () => Date.now() }, baseline));

  return { root, run, setRoutes: (next: string[]) => (routes = next) };
}

describe('scan', () => {
  it('stays silent on the first scan and while nothing changes', async () => {
    const { run } = repo();

    expect(await run()).toEqual([]);
    expect(await run()).toEqual([]);
  });

  it('requests once for a new commit', async () => {
    const { root, run } = repo();
    await run();
    writeFileSync(join(root, 'b.txt'), '2');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'two');

    const first = await run();

    expect(first.map((r) => r.signal.kind)).toEqual([SignalKind.NewCommits]);
    expect(first[0].agent).toBe('developer');
    expect(await run()).toEqual([]);
    expect((await loadSignals(root)).pending.length).toBe(1);
  });

  it('requests for a route that is not in a flow', async () => {
    const { run, setRoutes } = repo();
    await run();
    setRoutes(['/', '/checkout']);

    expect((await run()).map((r) => r.signal.route)).toEqual(['/checkout']);
  });

  it('requests for a broken flow that a replay recorded', async () => {
    const { root, run } = repo();
    await run();
    await recordReading(root, 'flows', [{ slug: 'signup', route: '/signup', state: FlowState.Broken }], 1);

    const found = await run();

    expect(found.map((r) => [r.signal.kind, r.signal.route])).toEqual([[SignalKind.BrokenFlow, '/signup']]);
  });
});
