import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BranchOutcome } from '../../messages';
import { gitWorktrees } from '../agent-runs/git-worktrees';
import { nodeGit } from '../node-git';
import { branchFolder, branchVisit } from './branch-visit';
import { gitBranches } from './git-branches';

const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'P', GIT_AUTHOR_EMAIL: 'p@example.com', GIT_COMMITTER_NAME: 'P', GIT_COMMITTER_EMAIL: 'p@example.com' };
const made: string[] = [];

const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, stdio: 'pipe' }).toString().trim();

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function project({ working = [] as string[], inProject = true } = {}) {
  const shelf = realpathSync(mkdtempSync(join(tmpdir(), 'visit-')));
  made.push(shelf);
  const root = join(shelf, 'app');
  mkdirSync(join(root, 'node_modules/dep'), { recursive: true });
  sh(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, '.gitignore'), 'node_modules\n');
  writeFileSync(join(root, 'page.txt'), 'main\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-qm', 'one');
  sh(root, 'switch', '-qc', 'feature');
  writeFileSync(join(root, 'page.txt'), 'feature\n');
  sh(root, 'commit', '-qam', 'two');
  sh(root, 'switch', '-q', 'main');

  const git = nodeGit(root, ENV);
  const branches = gitBranches({ run: git });
  const opened: string[] = [];
  const visit = branchVisit({
    git,
    inProject: () => inProject,
    working: () => working.map((dir) => join(root, dir)),
    dirty: branches.dirty,
    switchHere: branches.switchBranch,
    copy: (branch) => gitWorktrees(root, ENV).checkoutOf(branch),
    open: async (path) => void opened.push(path)
  });

  return { root, visit, opened };
}

describe('the folder of a branch', () => {
  it('stays in the same part of the repository when the project is a subfolder', async () => {
    const { root } = project();
    mkdirSync(join(root, 'apps/web'), { recursive: true });
    writeFileSync(join(root, 'apps/web/page.txt'), 'web\n');
    sh(root, 'add', '-A');
    sh(root, 'commit', '-qm', 'web');
    const web = join(root, 'apps/web');
    const folder = (branch: string) => branchFolder(nodeGit(web, ENV), branch, (name) => gitWorktrees(web, ENV).checkoutOf(name));

    expect(await folder('main')).toBe(web);

    sh(root, 'switch', '-qc', 'other');
    const copy = await folder('main');

    expect(readFileSync(join(copy, 'page.txt'), 'utf8')).toBe('web\n');
    expect(await folder('main')).toBe(copy);
  });
});

describe('choosing a branch to look at', () => {
  it('switches the folder when it is clean and nobody works in it', async () => {
    const { root, visit, opened } = project();

    expect((await visit('feature'))?.outcome).toBe(BranchOutcome.Done);
    expect(sh(root, 'branch', '--show-current')).toBe('feature');
    expect(opened).toEqual([]);
  });

  it('leaves the folder of a working agent alone and opens the branch next to it', async () => {
    const { root, visit, opened } = project({ working: ['.'] });

    await visit('feature');

    expect(sh(root, 'branch', '--show-current')).toBe('main');
    expect(readFileSync(join(root, 'page.txt'), 'utf8')).toBe('main\n');
    expect(sh(opened[0], 'branch', '--show-current')).toBe('feature');
    expect(readFileSync(join(opened[0], 'page.txt'), 'utf8')).toBe('feature\n');
    expect(existsSync(join(opened[0], 'node_modules/dep'))).toBe(true);
  });

  it('counts an agent that works in a folder of the project', async () => {
    const { root, visit } = project({ working: ['apps/web'] });

    await visit('feature');

    expect(sh(root, 'branch', '--show-current')).toBe('main');
  });

  it('ignores an agent that works in its own copy', async () => {
    const { root, visit } = project({ working: ['../.feega-worktrees/one'] });

    await visit('feature');

    expect(sh(root, 'branch', '--show-current')).toBe('feature');
  });

  it('keeps unsaved changes where they are', async () => {
    const { root, visit, opened } = project();
    writeFileSync(join(root, 'page.txt'), 'unsaved\n');
    writeFileSync(join(root, 'new.txt'), 'new\n');

    await visit('feature');

    expect(readFileSync(join(root, 'page.txt'), 'utf8')).toBe('unsaved\n');
    expect(existsSync(join(root, 'new.txt'))).toBe(true);
    expect(readFileSync(join(opened[0], 'page.txt'), 'utf8')).toBe('feature\n');
  });

  it('goes back to the folder that already has the branch, with its edits', async () => {
    const { root, visit, opened } = project({ working: ['.'] });
    await visit('feature');
    writeFileSync(join(opened[0], 'page.txt'), 'edited in the copy\n');

    await visit('main');
    await visit('feature');

    expect(opened.slice(1)).toEqual([root, opened[0]]);
    expect(readFileSync(join(opened[2], 'page.txt'), 'utf8')).toBe('edited in the copy\n');
  });

  it('opens a branch again when its old copy moved to another branch', async () => {
    const { visit, opened } = project({ working: ['.'] });
    await visit('feature');
    sh(opened[0], 'switch', '-qc', 'elsewhere');

    await visit('feature');

    expect(opened[1]).not.toBe(opened[0]);
    expect(sh(opened[1], 'branch', '--show-current')).toBe('feature');
  });

  it('never moves the project folder while the person looks at a copy', async () => {
    const { root, visit, opened } = project({ inProject: false });

    await visit('feature');

    expect(sh(root, 'branch', '--show-current')).toBe('main');
    expect(opened).toHaveLength(1);
  });

  it('says when the branch does not exist', async () => {
    const { visit, opened } = project();

    expect((await visit('--detach'))?.outcome).toBe(BranchOutcome.Failed);
    expect(opened).toEqual([]);
  });
});
