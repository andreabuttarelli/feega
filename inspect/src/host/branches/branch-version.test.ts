import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GIT_MISSING, type GitRun } from '../git-panel';
import { nodeGit } from '../node-git';
import { branchVersion } from './branch-version';

const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'P', GIT_AUTHOR_EMAIL: 'p@example.com', GIT_COMMITTER_NAME: 'P', GIT_COMMITTER_EMAIL: 'p@example.com' };
const made: string[] = [];

const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, stdio: 'pipe' }).toString().trim();

const temp = () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'version-')));
  made.push(dir);

  return dir;
};

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function repo() {
  const root = temp();
  sh(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'page.txt'), 'main\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-qm', 'one');

  return root;
}

const read = (run: GitRun, folder: string) => branchVersion({ run, folder: () => folder }).read();

describe('the version of the folder on screen', () => {
  it('names the branch, short commit, clean tree and folder', async () => {
    const root = repo();

    expect(await read(nodeGit(root, ENV), root)).toEqual({ branch: 'main', folder: root, commit: sh(root, 'rev-parse', '--short', 'HEAD'), unsaved: false });
  });

  it('marks a folder with unsaved changes', async () => {
    const root = repo();
    writeFileSync(join(root, 'page.txt'), 'changed\n');

    expect(await read(nodeGit(root, ENV), root)).toMatchObject({ branch: 'main', unsaved: true });
  });

  it('does not count the files Feega keeps for itself as unsaved', async () => {
    const root = repo();
    mkdirSync(join(root, '.feega'));
    writeFileSync(join(root, '.feega/face.json'), '{}');

    expect(await read(nodeGit(root, ENV), root)).toMatchObject({ unsaved: false });
  });

  it('has no branch on a detached HEAD', async () => {
    const root = repo();
    sh(root, 'switch', '--detach', 'HEAD');

    expect(await read(nodeGit(root, ENV), root)).toMatchObject({ branch: null, unsaved: false });
  });

  it('is null in a folder that is not a repository', async () => {
    const folder = temp();

    expect(await read(nodeGit(folder, ENV), folder)).toBeNull();
  });

  it('is null when git is not there', async () => {
    const folder = temp();
    const missing: GitRun = async () => ({ code: GIT_MISSING, out: '', err: '' });

    expect(await read(missing, folder)).toBeNull();
  });

  it('reads again when another folder opens before git answers', async () => {
    const first = repo();
    const second = repo();
    sh(second, 'switch', '-qc', 'other');
    let shown = first;
    const run: GitRun = async (args) => {
      const out = await nodeGit(shown, ENV)(args);
      shown = second;

      return out;
    };

    expect(await branchVersion({ run, folder: () => shown }).read()).toMatchObject({ branch: 'other', folder: second });
  });

  it('drops an older reading that ends after a newer one', async () => {
    const root = repo();
    const held: (() => void)[] = [];
    let hold = true;
    const run: GitRun = async (args) => {
      const out = await nodeGit(root, ENV)(args);
      hold && (await new Promise<void>((done) => held.push(done)));

      return out;
    };
    const shown = branchVersion({ run, folder: () => root });
    const older = shown.latest();
    await expect.poll(() => held.length).toBe(2);
    hold = false;
    writeFileSync(join(root, 'page.txt'), 'changed\n');

    expect(await shown.latest()).toMatchObject({ unsaved: true });
    held.forEach((done) => done());
    expect(await older).toBeUndefined();
  });
});
