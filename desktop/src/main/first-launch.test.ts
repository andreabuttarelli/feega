import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Tree } from '../../../inspect/src/host/app-root';
import { Launch, launchCandidates, launchPlan } from './first-launch';

const WEB = JSON.stringify({ scripts: { dev: 'vite' }, devDependencies: { vite: '5' } });

const at = (path: string) => resolve(path);

const treeOf = (files: Record<string, string>): Tree => {
  const store = new Map(Object.entries(files).map(([file, text]) => [at(file), text]));
  const paths = [...store.keys()];
  const under = (path: string, file: string) => file.startsWith(`${path}${sep}`);
  return {
    has: async (path) => paths.some((file) => file === path || under(path, file)),
    dirs: async (path) => [...new Set(paths.filter((file) => under(path, file)).map((file) => file.slice(path.length + sep.length).split(sep)[0]))].filter((name) => paths.some((file) => under(join(path, name), file))),
    runs: async (dir) => store.get(join(dir, 'package.json')) === WEB
  };
};

describe('the first launch of the desktop app', () => {
  it('opens the project it was launched in', async () => {
    const tree = treeOf({ [at('/work/site/package.json')]: WEB });

    expect(await launchPlan([at('/work/site')], tree)).toEqual({ step: Launch.Project, dir: at('/work/site') });
  });

  it('opens a monorepo through its base app', async () => {
    const tree = treeOf({ [at('/work/mono/package.json')]: '{}', [at('/work/mono/apps/web/package.json')]: WEB });

    expect(await launchPlan([at('/work/mono')], tree)).toEqual({ step: Launch.Project, dir: at('/work/mono') });
  });

  it('shows Home when the folder is not a project', async () => {
    const tree = treeOf({ [at('/work/notes/todo.md')]: '' });

    expect(await launchPlan([at('/work/notes')], tree)).toEqual({ step: Launch.Home });
  });

  it('shows Home when it was launched with nothing to open', async () => {
    expect(await launchPlan([], treeOf({}))).toEqual({ step: Launch.Home });
  });

  it('takes the first candidate that is a project', async () => {
    const tree = treeOf({ [at('/work/site/package.json')]: WEB });

    expect(await launchPlan([at('/work/notes'), at('/work/site')], tree)).toEqual({ step: Launch.Project, dir: at('/work/site') });
  });
});

describe('where the desktop app was launched', () => {
  const NOWHERE = [at('/'), at('/Users/me')];

  it('prefers a path argument over the working folder', () => {
    expect(launchCandidates({ argv: ['/Feega', at('/work/a')], cwd: at('/work/b'), packaged: true, nowhere: NOWHERE })).toEqual([at('/work/a'), at('/work/b')]);
  });

  it('skips the app script of a development run and the flags', () => {
    expect(launchCandidates({ argv: ['electron', '.', '--inspect', at('/work/a')], cwd: at('/'), packaged: false, nowhere: NOWHERE })).toEqual([at('/work/a')]);
  });

  it('skips the app script of a development run even after flags', () => {
    expect(launchCandidates({ argv: ['electron', '--inspect=0', at('/app/desktop'), '--user-data-dir=/tmp/x'], cwd: at('/'), packaged: false, nowhere: NOWHERE })).toEqual([]);
  });

  it('resolves a relative path against the working folder', () => {
    expect(launchCandidates({ argv: ['/Feega', 'site'], cwd: at('/work'), packaged: true, nowhere: NOWHERE })).toEqual([at('/work/site'), at('/work')]);
  });

  it('ignores the folders a launcher starts in', () => {
    expect(launchCandidates({ argv: ['/Feega'], cwd: at('/Users/me'), packaged: true, nowhere: NOWHERE })).toEqual([]);
  });

  it('ignores a sign-in link', () => {
    expect(launchCandidates({ argv: ['/Feega', 'feega://signin?code=1'], cwd: at('/'), packaged: true, nowhere: NOWHERE })).toEqual([]);
  });
});
