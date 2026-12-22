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
  const gather = () =>
    projectFacts(
      {
        root,
        routes: async () => (routeCalls += 1, ['/']),
        git: runnerOf('git'),
        now: Date.now,
        memo
      },
      null
    );

  return { root, gather, routeCalls: () => routeCalls };
}

describe('projectFacts', () => {
  it('does not scan routes again when nothing changed', async () => {
    const { gather, routeCalls } = repo();

    await gather();
    await gather();

    expect(routeCalls()).toBe(1);
  });

  it('scans routes again once a file changed', async () => {
    const { root, gather, routeCalls } = repo();
    await gather();
    writeFileSync(join(root, 'b.txt'), '2');

    await gather();

    expect(routeCalls()).toBe(2);
  });
});
