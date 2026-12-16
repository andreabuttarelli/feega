import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Tree } from '../../../inspect/src/host/app-root';
import { Launch, launchCandidates, launchPlan } from './first-launch';

const WEB = JSON.stringify({ scripts: { dev: 'vite' }, devDependencies: { vite: '5' } });

const treeOf = (files: Record<string, string>): Tree => {
  const paths = Object.keys(files);
  return {
    has: async (path) => paths.some((file) => file === path || file.startsWith(`${path}/`)),
    dirs: async (path) => [...new Set(paths.filter((file) => file.startsWith(`${path}/`)).map((file) => file.slice(path.length + 1).split('/')[0]))].filter((name) => paths.some((file) => file.startsWith(`${join(path, name)}/`))),
    runs: async (dir) => files[join(dir, 'package.json')] === WEB
  };
};

describe('the first launch of the desktop app', () => {
  it('opens the project it was launched in', async () => {
    const tree = treeOf({ '/work/site/package.json': WEB });

    expect(await launchPlan(['/work/site'], tree)).toEqual({ step: Launch.Project, dir: '/work/site' });
  });

  it('opens a monorepo through its base app', async () => {
    const tree = treeOf({ '/work/mono/package.json': '{}', '/work/mono/apps/web/package.json': WEB });

    expect(await launchPlan(['/work/mono'], tree)).toEqual({ step: Launch.Project, dir: '/work/mono' });
  });

  it('shows Home when the folder is not a project', async () => {
    const tree = treeOf({ '/work/notes/todo.md': '' });

    expect(await launchPlan(['/work/notes'], tree)).toEqual({ step: Launch.Home });
  });

  it('shows Home when it was launched with nothing to open', async () => {
    expect(await launchPlan([], treeOf({}))).toEqual({ step: Launch.Home });
  });

  it('takes the first candidate that is a project', async () => {
    const tree = treeOf({ '/work/site/package.json': WEB });

    expect(await launchPlan(['/work/notes', '/work/site'], tree)).toEqual({ step: Launch.Project, dir: '/work/site' });
  });
});

describe('where the desktop app was launched', () => {
  const NOWHERE = ['/', '/Users/me'];

  it('prefers a path argument over the working folder', () => {
    expect(launchCandidates({ argv: ['/Feega', '/work/a'], cwd: '/work/b', packaged: true, nowhere: NOWHERE })).toEqual(['/work/a', '/work/b']);
  });

  it('skips the app script of a development run and the flags', () => {
    expect(launchCandidates({ argv: ['electron', '.', '--inspect', '/work/a'], cwd: '/', packaged: false, nowhere: NOWHERE })).toEqual(['/work/a']);
  });

  it('skips the app script of a development run even after flags', () => {
    expect(launchCandidates({ argv: ['electron', '--inspect=0', '/app/desktop', '--user-data-dir=/tmp/x'], cwd: '/', packaged: false, nowhere: NOWHERE })).toEqual([]);
  });

  it('resolves a relative path against the working folder', () => {
    expect(launchCandidates({ argv: ['/Feega', 'site'], cwd: '/work', packaged: true, nowhere: NOWHERE })).toEqual(['/work/site', '/work']);
  });

  it('ignores the folders a launcher starts in', () => {
    expect(launchCandidates({ argv: ['/Feega'], cwd: '/Users/me', packaged: true, nowhere: NOWHERE })).toEqual([]);
  });

  it('ignores a sign-in link', () => {
    expect(launchCandidates({ argv: ['/Feega', 'feega://signin?code=1'], cwd: '/', packaged: true, nowhere: NOWHERE })).toEqual([]);
  });
});
