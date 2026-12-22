import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runnerOf } from '../git-runner';
import { factsMemo, projectFacts } from './signal-facts';

const git = (root: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root });

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'facts-'));
  git(root, 'init', '-q');
  writeFileSync(join(root, 'a.txt'), '1');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'one');
  let routeCalls = 0;
  const memo = factsMemo();
  let version = 0;
  const gather = () =>
    projectFacts(
      {
        root,
        routes: async () => (routeCalls += 1, ['/']),
        git: runnerOf('git'),
        now: Date.now,
        memo,
        version: () => version
      },
      null
    );

  return { root, gather, routeCalls: () => routeCalls, changed: () => (version += 1) };
}

describe('projectFacts', () => {
  it('does not scan routes again when nothing changed', async () => {
    const { gather, routeCalls } = repo();

    await gather();
    await gather();

    expect(routeCalls()).toBe(1);
  });

  it('scans routes again when a dirty file is edited again', async () => {
    const { root, gather, routeCalls, changed } = repo();
    writeFileSync(join(root, 'a.txt'), '2');
    await gather();
    writeFileSync(join(root, 'a.txt'), '3');
    changed();

    await gather();

    expect(routeCalls()).toBe(2);
  });
});
