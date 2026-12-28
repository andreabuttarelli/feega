import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gitWorktrees } from './git-worktrees';
import { CHECKPOINT_REF } from '../checkpoints/snapshot';
import { isPeekPath } from './peek-path';
import { WorktreeKind } from './worktrees';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

function repo(sub = '') {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-wt-')));
  made.push(parent);
  const top = join(parent, 'site');
  mkdirSync(join(top, sub, 'src'), { recursive: true });
  sh(top, 'init', '-q', '-b', 'main');
  writeFileSync(join(top, sub, 'src/a.txt'), 'a\n');
  writeFileSync(join(top, sub, 'src/b.txt'), 'b\n');
  writeFileSync(join(top, '.gitignore'), 'ignored.txt\n');
  sh(top, 'add', '-A');
  sh(top, 'commit', '-q', '-m', 'first');

  return { top, root: join(top, sub), base: sh(top, 'rev-parse', 'HEAD') };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('gitWorktrees', () => {
  it('adds a worktree beside the project on feega/agent-<id> at the base, leaving the user tree alone', async () => {
    const { top, root, base } = repo();
    writeFileSync(join(root, 'src/a.txt'), 'user is mid-edit\n');
    const status = sh(top, 'status', '--porcelain');

    const checkout = await gitWorktrees(root, ENV).add('one', base);

    expect(checkout.branch).toBe('feega/agent-one');
    expect(dirname(dirname(checkout.dir))).toBe(dirname(top));
    expect(checkout.dir.startsWith(top)).toBe(false);
    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('a\n');
    expect(sh(checkout.dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('feega/agent-one');
    expect(sh(top, 'status', '--porcelain')).toBe(status);
    expect(sh(top, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
  });

  it('reports what the agent added, changed and deleted against the base, ignoring ignored files', async () => {
    const { root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const { dir } = await worktrees.add('one', base);

    writeFileSync(join(dir, 'src/a.txt'), 'rounder\n');
    rmSync(join(dir, 'src/b.txt'));
    writeFileSync(join(dir, 'src/new.txt'), 'new\n');
    writeFileSync(join(dir, 'ignored.txt'), 'nope\n');

    const delta = await worktrees.delta({ id: 'one', dir, home: dir, branch: 'feega/agent-one', base });
    const byPath = Object.fromEntries(delta.map((d) => [d.path, [d.before?.toString() ?? null, d.after?.toString() ?? null]]));

    expect(byPath).toEqual({ 'src/a.txt': ['a\n', 'rounder\n'], 'src/b.txt': ['b\n', null], 'src/new.txt': [null, 'new\n'] });
  });

  it('keeps parallel worktrees apart', async () => {
    const { root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const one = await worktrees.add('one', base);
    const two = await worktrees.add('two', base);

    writeFileSync(join(one.dir, 'src/a.txt'), 'from one\n');
    writeFileSync(join(two.dir, 'src/a.txt'), 'from two\n');

    expect((await worktrees.delta(one)).map((d) => d.after?.toString())).toEqual(['from one\n']);
    expect((await worktrees.delta(two)).map((d) => d.after?.toString())).toEqual(['from two\n']);
    expect(readFileSync(join(root, 'src/a.txt'), 'utf8')).toBe('a\n');
  });

  it('works when the project is a folder inside the repository', async () => {
    const { top, root, base } = repo('apps/web');
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);

    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('a\n');
    writeFileSync(join(checkout.dir, 'src/a.txt'), 'changed\n');

    const delta = await worktrees.delta(checkout);

    expect(delta.map((d) => d.path)).toEqual(['src/a.txt']);
    expect(delta[0].before?.toString()).toBe('a\n');
    expect(checkout.home.startsWith(top)).toBe(false);
  });

  it('removes the worktree and its branch, and lists leftovers until then', async () => {
    const { top, root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);
    await worktrees.add('two', base);

    expect((await worktrees.leftovers()).map((l) => l.id).sort()).toEqual(['one', 'two']);

    await worktrees.remove(checkout);

    expect(existsSync(checkout.home)).toBe(false);
    expect(sh(top, 'branch', '--list', 'feega/agent-one')).toBe('');
    expect((await worktrees.leftovers()).map((l) => l.id)).toEqual(['two']);
    expect(sh(top, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
  });

  it('removes a worktree whose folder is already gone', async () => {
    const { top, root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);
    rmSync(checkout.home, { recursive: true });

    await worktrees.remove(checkout);

    expect(sh(top, 'branch', '--list', 'feega/agent-one')).toBe('');
    expect(await worktrees.leftovers()).toEqual([]);
  });

  it('commits with the summary of the turn, falling back to Agent changes', async () => {
    const { root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const one = await worktrees.add('one', base);
    writeFileSync(join(one.dir, 'src/a.txt'), 'one\n');
    await worktrees.delta(one, 'Made a one');
    const two = await worktrees.add('two', base);
    writeFileSync(join(two.dir, 'src/a.txt'), 'two\n');
    await worktrees.delta(two);

    expect(sh(one.home, 'log', '-1', '--format=%s')).toBe('Made a one');
    expect(sh(two.home, 'log', '-1', '--format=%s')).toBe('Agent changes');
  });

  it('links the installed dependencies into the worktree so no install runs there', async () => {
    const { top, root } = repo();
    writeFileSync(join(top, '.gitignore'), 'node_modules\n');
    sh(top, 'commit', '-qam', 'ignore dependencies');
    const base = sh(top, 'rev-parse', 'HEAD');
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });

    const checkout = await gitWorktrees(root, ENV).add('one', base);

    expect(lstatSync(join(checkout.dir, 'node_modules/pkg')).isSymbolicLink()).toBe(true);
    expect(existsSync(join(checkout.dir, 'node_modules/pkg'))).toBe(true);
  });

  it('keeps the dependency link out of the agent changes', async () => {
    const { top, root } = repo();
    writeFileSync(join(top, '.gitignore'), 'node_modules\n');
    sh(top, 'commit', '-qam', 'ignore dependencies');
    const base = sh(top, 'rev-parse', 'HEAD');
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);
    writeFileSync(join(checkout.dir, 'src/c.txt'), 'c\n');

    const changes = await worktrees.delta(checkout);

    expect(changes.map((change) => change.path)).toEqual(['src/c.txt']);
  });

  it('keeps dependency folders out of the agent changes when the project does not ignore them', async () => {
    const { root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);
    mkdirSync(join(checkout.dir, 'node_modules/.feega-inspect'), { recursive: true });
    writeFileSync(join(checkout.dir, 'node_modules/.feega-inspect/bridge.js'), 'x\n');
    writeFileSync(join(checkout.dir, 'src/c.txt'), 'c\n');

    const changes = await worktrees.delta(checkout);

    expect(changes.map((change) => change.path)).toEqual(['src/c.txt']);
  });

  it('does not link dependencies when git would track the link', async () => {
    const { root, base } = repo();
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });

    const checkout = await gitWorktrees(root, ENV).add('one', base);

    expect(existsSync(join(checkout.dir, 'node_modules'))).toBe(false);
  });

  describe('skills', () => {
    const skill = (at: string, name: string) => {
      mkdirSync(join(at, '.claude/skills', name), { recursive: true });
      writeFileSync(join(at, '.claude/skills', name, 'SKILL.md'), `---\nname: ${name}\ndescription: d\n---\n`);
    };

    it('shows the project skills that git does not track inside the worktree', async () => {
      const { root, base } = repo();
      skill(root, 'untracked-skill');

      const checkout = await gitWorktrees(root, ENV).add('one', base);

      expect(readFileSync(join(checkout.dir, '.claude/skills/untracked-skill/SKILL.md'), 'utf8')).toContain('untracked-skill');
    });

    it('shows the skills of a gitignored skills folder', async () => {
      const { top, root } = repo();
      writeFileSync(join(top, '.gitignore'), '.claude/skills\n');
      sh(top, 'commit', '-qam', 'ignore skills');
      skill(root, 'hidden-skill');

      const checkout = await gitWorktrees(root, ENV).add('one', sh(top, 'rev-parse', 'HEAD'));

      expect(existsSync(join(checkout.dir, '.claude/skills/hidden-skill/SKILL.md'))).toBe(true);
    });

    it('shows the repository skills to an agent working in a folder of the repository', async () => {
      const { top, root } = repo('apps/web');
      skill(top, 'repo-skill');
      const base = sh(top, 'rev-parse', 'HEAD');

      const checkout = await gitWorktrees(root, ENV).add('one', base);

      expect(existsSync(join(checkout.home, '.claude/skills/repo-skill/SKILL.md'))).toBe(true);
    });

    it('keeps the skills link out of the agent changes', async () => {
      const { root, base } = repo();
      skill(root, 'untracked-skill');
      const worktrees = gitWorktrees(root, ENV);
      const checkout = await worktrees.add('one', base);
      writeFileSync(join(checkout.dir, 'src/c.txt'), 'c\n');

      const changes = await worktrees.delta(checkout);

      expect(changes.map((change) => change.path)).toEqual(['src/c.txt']);
    });

    it('leaves skills that git tracks to git', async () => {
      const { top, root } = repo();
      skill(root, 'tracked-skill');
      sh(top, 'add', '-A');
      sh(top, 'commit', '-qm', 'skills');
      skill(root, 'later-untracked');

      const checkout = await gitWorktrees(root, ENV).add('one', sh(top, 'rev-parse', 'HEAD'));

      expect(lstatSync(join(checkout.dir, '.claude/skills')).isSymbolicLink()).toBe(false);
      expect(existsSync(join(checkout.dir, '.claude/skills/tracked-skill/SKILL.md'))).toBe(true);
    });

    it('sends a skill the agent proposes to the project, not to the agent changes', async () => {
      const { root, base } = repo();
      const worktrees = gitWorktrees(root, ENV);
      const checkout = await worktrees.add('one', base);

      mkdirSync(join(checkout.dir, '.feega/skills-proposed/lint'), { recursive: true });
      writeFileSync(join(checkout.dir, '.feega/skills-proposed/lint/SKILL.md'), 'draft\n');
      writeFileSync(join(checkout.dir, 'src/c.txt'), 'c\n');

      expect(readFileSync(join(root, '.feega/skills-proposed/lint/SKILL.md'), 'utf8')).toBe('draft\n');
      expect((await worktrees.delta(checkout)).map((change) => change.path)).toEqual(['src/c.txt']);
    });
  });

  describe('tool server configs', () => {
    it.each(['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json'])('shows an untracked %s inside the worktree and keeps it out of the agent changes', async (path) => {
      const { root, base } = repo();
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), '{}\n');
      const worktrees = gitWorktrees(root, ENV);
      const checkout = await worktrees.add('one', base);
      writeFileSync(join(checkout.dir, 'src/c.txt'), 'c\n');

      expect(readFileSync(join(checkout.dir, path), 'utf8')).toBe('{}\n');
      expect((await worktrees.delta(checkout)).map((change) => change.path)).toEqual(['src/c.txt']);
    });
  });

  it('gives the worktree its own vite cache and leaves the project one alone', async () => {
    const { top, root, base } = repo();
    writeFileSync(join(top, '.gitignore'), 'node_modules\n');
    mkdirSync(join(root, 'node_modules/.vite/deps'), { recursive: true });
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });
    writeFileSync(join(root, 'node_modules/pkg/index.js'), 'x\n');
    writeFileSync(join(root, 'node_modules/.vite/deps/main.json'), 'main\n');
    sh(top, 'add', '-A');
    sh(top, 'commit', '-q', '-m', 'ignore');

    const { dir } = await gitWorktrees(root, ENV).add('cache', sh(top, 'rev-parse', 'HEAD'));
    mkdirSync(join(dir, 'node_modules/.vite/deps'), { recursive: true });
    writeFileSync(join(dir, 'node_modules/.vite/deps/tree.json'), 'tree\n');

    expect(readFileSync(join(dir, 'node_modules/pkg/index.js'), 'utf8')).toBe('x\n');
    expect(lstatSync(join(dir, 'node_modules')).isSymbolicLink()).toBe(false);
    expect(existsSync(join(root, 'node_modules/.vite/deps/tree.json'))).toBe(false);
    expect(readFileSync(join(root, 'node_modules/.vite/deps/main.json'), 'utf8')).toBe('main\n');
    expect(base).toBeTruthy();
  });

  describe('npx tsc in the worktree', () => {
    const TSC_VERSION = 'Version 9.9.9';

    function installTypescript(into: string, store = join(into, 'node_modules/typescript')) {
      mkdirSync(join(store, 'bin'), { recursive: true });
      writeFileSync(join(store, 'package.json'), JSON.stringify({ name: 'typescript', version: '9.9.9', bin: { tsc: 'bin/tsc' } }));
      writeFileSync(join(store, 'bin/tsc'), `#!/usr/bin/env node\nconsole.log('${TSC_VERSION}');\n`);
      chmodSync(join(store, 'bin/tsc'), 0o755);
      mkdirSync(join(into, 'node_modules/.bin'), { recursive: true });
      symlinkSync('../typescript/bin/tsc', join(into, 'node_modules/.bin/tsc'));
    }

    function pnpmLayout(into: string) {
      const store = join(into, 'node_modules/.pnpm/typescript@9.9.9/node_modules/typescript');
      installTypescript(into, store);
      rmSync(join(into, 'node_modules/.bin/tsc'));
      writeFileSync(join(into, 'node_modules/.bin/tsc'), '#!/bin/sh\nbasedir=$(dirname "$0")\nexec node "$basedir/../typescript/bin/tsc" "$@"\n');
      chmodSync(join(into, 'node_modules/.bin/tsc'), 0o755);
      symlinkSync('.pnpm/typescript@9.9.9/node_modules/typescript', join(into, 'node_modules/typescript'));
    }

    function pnpmWorkspaceMember(top: string, member: string) {
      const dir = join(top, member);
      mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true });
      symlinkSync(join(top, 'node_modules/.pnpm/typescript@9.9.9/node_modules/typescript'), join(dir, 'node_modules/typescript'));
      writeFileSync(join(dir, 'node_modules/.bin/tsc'), '#!/bin/sh\nexec node "$(dirname "$0")/../typescript/bin/tsc" "$@"\n');
      chmodSync(join(dir, 'node_modules/.bin/tsc'), 0o755);
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: member.replace('/', '-') }));
    }

    const ignoreAndCommit = (top: string) => {
      writeFileSync(join(top, '.gitignore'), 'node_modules\n');
      sh(top, 'add', '-A');
      sh(top, 'commit', '-q', '-m', 'project');

      return sh(top, 'rev-parse', 'HEAD');
    };

    const tscVersionIn = (cwd: string) => execFileSync('npx', ['--no-install', 'tsc', '--version'], { cwd, env: ENV, encoding: 'utf8' }).trim();

    it('resolves in a plain npm project', async () => {
      const { top, root } = repo();
      installTypescript(root);
      const base = ignoreAndCommit(top);

      const { dir } = await gitWorktrees(root, ENV).add('npm', base);

      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

    it('resolves in a pnpm monorepo from the repository root', async () => {
      const { top, root } = repo();
      pnpmLayout(root);
      const base = ignoreAndCommit(top);

      const { dir } = await gitWorktrees(root, ENV).add('pnpm-root', base);

      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

    it('resolves in a pnpm workspace member opened as the project', async () => {
      const { top } = repo('packages/app');
      pnpmLayout(top);
      pnpmWorkspaceMember(top, 'packages/app');
      const base = ignoreAndCommit(top);

      const { dir } = await gitWorktrees(join(top, 'packages/app'), ENV).add('pnpm-member', base);

      expect(existsSync(join(dir, 'node_modules/.bin/tsc'))).toBe(true);
      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

    it('links every workspace member, not only the opened one', async () => {
      const { top, root } = repo();
      pnpmLayout(top);
      pnpmWorkspaceMember(top, 'packages/lib');
      pnpmWorkspaceMember(top, 'apps/web');
      const base = ignoreAndCommit(top);

      const { home } = await gitWorktrees(root, ENV).add('members', base);

      expect(existsSync(join(home, 'packages/lib/node_modules/.bin/tsc'))).toBe(true);
      expect(existsSync(join(home, 'apps/web/node_modules/.bin/tsc'))).toBe(true);
      expect(tscVersionIn(join(home, 'packages/lib'))).toBe(TSC_VERSION);
    });

    it('links nested node_modules of an npm workspace', async () => {
      const { top, root } = repo();
      mkdirSync(join(top, 'packages/lib'), { recursive: true });
      writeFileSync(join(top, 'packages/lib/package.json'), '{}');
      installTypescript(join(top, 'packages/lib'));
      const base = ignoreAndCommit(top);

      const { home } = await gitWorktrees(root, ENV).add('npm-ws', base);

      expect(tscVersionIn(join(home, 'packages/lib'))).toBe(TSC_VERSION);
    });

    it('resolves node_modules that sit above the repository', async () => {
      const { top, root, base } = repo('apps/web');
      installTypescript(dirname(top));

      const { dir } = await gitWorktrees(root, ENV).add('above', base);

      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

    it('resolves node_modules in a folder between the repository root and the app', async () => {
      const { top, root } = repo('apps/web');
      installTypescript(join(top, 'apps'));
      const base = ignoreAndCommit(top);

      const { dir } = await gitWorktrees(root, ENV).add('between', base);

      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

    it('resolves node_modules in the folder above the repository and the app together', async () => {
      const { top, root, base } = repo('apps/web');
      installTypescript(dirname(top));
      mkdirSync(join(root, 'node_modules'), { recursive: true });

      const { dir } = await gitWorktrees(root, ENV).add('both', base);

      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

    it('keeps nested links out of the agent changes', async () => {
      const { top, root } = repo();
      pnpmLayout(top);
      pnpmWorkspaceMember(top, 'packages/lib');
      const base = ignoreAndCommit(top);
      const worktrees = gitWorktrees(root, ENV);
      const checkout = await worktrees.add('clean', base);
      writeFileSync(join(checkout.dir, 'src/c.txt'), 'c\n');

      const changes = await worktrees.delta(checkout);

      expect(changes.map((change) => change.path)).toEqual(['src/c.txt']);
    });

    it('gives edit worktrees the same dependencies', async () => {
      const { top, root } = repo();
      installTypescript(root);
      const base = ignoreAndCommit(top);

      const { dir } = await gitWorktrees(root, ENV, WorktreeKind.Edit).add('edit', base);

      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

  describe('sibling repositories', () => {
    function twoRepos(sub = '') {
      const { top, root, base } = repo(sub);
      const sibling = join(dirname(top), 'shared');
      mkdirSync(join(sibling, 'lib'), { recursive: true });
      writeFileSync(join(sibling, 'lib/index.js'), "module.exports = 'from sibling';\n");
      writeFileSync(join(sibling, 'package.json'), JSON.stringify({ name: 'shared', main: 'lib/index.js' }));

      return { top, root, base, sibling };
    }

    it('resolves a ../ path that leaves the repository', async () => {
      const { root, base } = twoRepos();

      const { dir } = await gitWorktrees(root, ENV).add('alias', base);

      expect(readFileSync(join(dir, '..', 'shared', 'lib/index.js'), 'utf8')).toContain('from sibling');
    });

    it('resolves a ../ path from an app folder inside the repository', async () => {
      const { top, root, base } = twoRepos('apps/web');
      const { home } = await gitWorktrees(root, ENV).add('app', base);

      expect(existsSync(join(home, 'apps/web', '../../..', 'shared', 'lib/index.js'))).toBe(true);
      expect(top).toBeTruthy();
    });

    it('keeps a file: dependency symlink pointing at the original sibling', async () => {
      const { top, root, sibling } = twoRepos();
      mkdirSync(join(root, 'node_modules'), { recursive: true });
      symlinkSync('../../shared', join(root, 'node_modules/shared'));
      const base = ignoreAndCommit(top);

      const { dir } = await gitWorktrees(root, ENV).add('linked', base);

      expect(realpathSync(join(dir, 'node_modules/shared'))).toBe(realpathSync(sibling));
      expect(execFileSync('node', ['-p', "require('shared')"], { cwd: dir, encoding: 'utf8' }).trim()).toBe('from sibling');
    });

    it('resolves node_modules kept in the folder shared by both repositories', async () => {
      const { top, root, base } = twoRepos();
      installTypescript(dirname(top));

      const { dir } = await gitWorktrees(root, ENV).add('parent', base);

      expect(tscVersionIn(dir)).toBe(TSC_VERSION);
    });

    it('does not replace a sibling that shares the name of the repository', async () => {
      const { top, root, base } = twoRepos();

      const { dir } = await gitWorktrees(root, ENV).add('self', base);

      expect(existsSync(join(dir, '..', basename(top)))).toBe(false);
    });
  });
});

  describe('peeks', () => {
    it('checks a branch out detached beside the project, once, without touching the branch or the user tree', async () => {
      const { top, root } = repo();
      sh(top, 'branch', 'idea');
      const status = sh(top, 'status', '--porcelain');
      const worktrees = gitWorktrees(root, ENV);

      const first = await worktrees.peek('idea');
      const again = await worktrees.peek('idea');

      expect(again).toBe(first);
      expect(isPeekPath(first)).toBe(true);
      expect(sh(first, 'rev-parse', 'HEAD')).toBe(sh(top, 'rev-parse', 'idea'));
      expect(sh(first, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('HEAD');
      expect(sh(top, 'status', '--porcelain')).toBe(status);
      expect(await worktrees.leftovers()).toEqual([]);
    });

    it('removes a peek and refuses any other path', async () => {
      const { top, root, base } = repo();
      sh(top, 'branch', 'idea');
      const worktrees = gitWorktrees(root, ENV);
      const peeked = await worktrees.peek('idea');
      const checkout = await worktrees.add('one', base);

      await worktrees.unpeek(peeked);

      expect(existsSync(peeked)).toBe(false);
      expect(sh(top, 'branch', '--list', 'idea')).toContain('idea');
      await expect(worktrees.unpeek(checkout.home)).rejects.toThrow();
      expect(existsSync(checkout.home)).toBe(true);
    });

    it('removes a peek of a checkpoint, whose commit lives on no branch', async () => {
      const { top, root } = repo();
      const ref = `${CHECKPOINT_REF}one`;
      sh(top, 'update-ref', ref, sh(top, 'commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', 'checkpoint'));
      const worktrees = gitWorktrees(root, ENV);
      const peeked = await worktrees.peek(ref);

      await worktrees.unpeek(peeked);

      expect(existsSync(peeked)).toBe(false);
    });

    it('keeps a peek that holds an edit or a commit of its own', async () => {
      const { top, root } = repo();
      sh(top, 'branch', 'idea');
      sh(top, 'branch', 'other');
      const worktrees = gitWorktrees(root, ENV);
      const edited = await worktrees.peek('idea');
      const committed = await worktrees.peek('other');
      writeFileSync(join(edited, 'src/a.txt'), 'mine\n');
      writeFileSync(join(committed, 'src/b.txt'), 'mine\n');
      sh(committed, 'add', '-A');
      sh(committed, 'commit', '-q', '-m', 'mine');

      await worktrees.unpeek(edited);
      await worktrees.unpeek(committed);

      expect(readFileSync(join(edited, 'src/a.txt'), 'utf8')).toBe('mine\n');
      expect(existsSync(committed)).toBe(true);
    });
  });
  describe('a project that ignores the folder of the shared links', () => {
    const RULES = ['.feega', '.feega/', '/.feega', '.feega/*', '*', '**/.feega'];

    function ignoring(rule: string, sub = '') {
      const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-wt-')));
      made.push(parent);
      const top = join(parent, 'site');
      mkdirSync(join(top, sub, 'src'), { recursive: true });
      sh(top, 'init', '-q', '-b', 'main');
      writeFileSync(join(top, sub, 'src/a.txt'), 'a\n');
      writeFileSync(join(top, '.gitignore'), `${rule}\n`);
      sh(top, 'add', '-A', '-f');
      sh(top, 'commit', '-q', '-m', 'first');

      return { top, root: join(top, sub), base: sh(top, 'rev-parse', 'HEAD') };
    }

    it.each(RULES)('reports the agent changes when .gitignore says %s', async (rule) => {
      const { root, base } = ignoring(rule);
      const worktrees = gitWorktrees(root, ENV);
      const checkout = await worktrees.add('one', base);
      writeFileSync(join(checkout.dir, 'src/a.txt'), 'changed\n');

      const changes = await worktrees.delta(checkout);

      expect(changes.map((change) => change.path)).toEqual(['src/a.txt']);
    });

    it.each(RULES)('names a file the agent wrote into the ignored folder when .gitignore says %s', async (rule) => {
      const { root, base } = ignoring(rule);
      const worktrees = gitWorktrees(root, ENV);
      const checkout = await worktrees.add('one', base);
      mkdirSync(join(checkout.dir, '.feega'), { recursive: true });
      writeFileSync(join(checkout.dir, '.feega/note.md'), 'mine\n');

      const changes = await worktrees.delta(checkout);

      expect(changes).toEqual([]);
      expect(await worktrees.ignored(checkout)).toContain('.feega/note.md');
    });

    it('works when the rule sits in a folder above the project', async () => {
      const { root, base } = ignoring('.feega', 'app');
      const worktrees = gitWorktrees(root, ENV);
      const checkout = await worktrees.add('one', base);
      writeFileSync(join(checkout.dir, 'src/a.txt'), 'changed\n');

      const changes = await worktrees.delta(checkout);

      expect(changes.map((change) => change.path)).toEqual(['src/a.txt']);
    });

    it('works when the rule is in the global gitignore', async () => {
      const { root, base, top } = ignoring('nothing-here');
      const global = join(dirname(top), 'global-ignore');
      writeFileSync(global, '.feega\n');
      const env = { ...ENV, GIT_CONFIG_GLOBAL: join(dirname(top), 'gitconfig') };
      writeFileSync(env.GIT_CONFIG_GLOBAL, `[core]\n\texcludesFile = ${global}\n`);
      const worktrees = gitWorktrees(root, env);
      const checkout = await worktrees.add('one', base);
      writeFileSync(join(checkout.dir, 'src/a.txt'), 'changed\n');

      const changes = await worktrees.delta(checkout);

      expect(changes.map((change) => change.path)).toEqual(['src/a.txt']);
    });
  });
});
