import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeployTarget } from '../../messages';
import { factsOf } from './deploy-facts';
import { recordDeploy } from './deploy-history';
import { saveDeploy } from './deploy-script';

const git = (root: string, ...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'feega-facts-'));
  git(root, 'init', '-q');
  git(root, 'config', 'user.email', 'ada@example.com');
  git(root, 'config', 'user.name', 'Ada');
  writeFileSync(join(root, 'a.txt'), '1');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'one');

  return root;
}

const head = (root: string) => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim();

describe('what the Publish panel shows for a target', () => {
  it('a target without a script is not ready and carries the prompt to set it up', async () => {
    const facts = await factsOf(repo(), DeployTarget.Staging);

    expect(facts).toMatchObject({ target: DeployTarget.Staging, ready: false, url: null, at: null, by: null, changes: null });
    expect(facts.prompt).toContain('.feega/deploy-staging.sh');
  });

  it('shows the last deploy, who made it, and the commits since', async () => {
    const root = repo();
    saveDeploy(root, DeployTarget.Production, 'echo ok\n');
    recordDeploy(root, DeployTarget.Production, { url: 'https://shop.example.com', at: 1000, by: 'Ada', commit: head(root) });
    writeFileSync(join(root, 'b.txt'), '2');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'two');

    expect(await factsOf(root, DeployTarget.Production)).toMatchObject({ ready: true, url: 'https://shop.example.com', at: 1000, by: 'Ada', changes: 1 });
  });
});
