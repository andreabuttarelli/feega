import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { settingsUntracked } from './settings-tracking';

let root = '';

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev' } });

async function repo(withSettings: boolean) {
  root = await mkdtemp(join(tmpdir(), 'feega-tracking-'));
  git('init', '-q');
  await writeFile(join(root, 'a.txt'), 'a');
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  if (withSettings) {
    await mkdir(join(root, '.feega'), { recursive: true });
    await writeFile(join(root, '.feega', 'swarm.json'), '{}');
  }
}

describe('settingsUntracked', () => {
  it('is true when .feega exists and git does not track it', async () => {
    await repo(true);

    expect(await settingsUntracked(root)).toBe(true);
  });

  it('is false once the settings are committed', async () => {
    await repo(true);
    git('add', '.feega');
    git('commit', '-q', '-m', 'settings');

    expect(await settingsUntracked(root)).toBe(false);
  });

  it('is false with no .feega folder', async () => {
    await repo(false);

    expect(await settingsUntracked(root)).toBe(false);
  });

  it('is false outside a git repository', async () => {
    root = await mkdtemp(join(tmpdir(), 'feega-tracking-'));
    await mkdir(join(root, '.feega'));
    await writeFile(join(root, '.feega', 'swarm.json'), '{}');

    expect(await settingsUntracked(root)).toBe(false);
  });
});
