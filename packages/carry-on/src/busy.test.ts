import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gitBusy } from './busy';
import { realRepo, type RealRepo } from './testing/real-repo';

const repos: RealRepo[] = [];

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

function repoWith() {
  const repo = realRepo({ 'a.txt': 'a\n' });
  repos.push(repo);

  return { repo, gitDir: join(repo.dir, '.git') };
}

describe('is git busy with something of the person', () => {
  it('is not, on a quiet repository', () => {
    expect(gitBusy(repoWith().gitDir)).toBe(false);
  });

  it('is, while a command holds the index', () => {
    const { gitDir } = repoWith();
    writeFileSync(join(gitDir, 'index.lock'), '');

    expect(gitBusy(gitDir)).toBe(true);
  });

  it.each(['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG'])('is, in the middle of %s', (name) => {
    const { gitDir } = repoWith();
    writeFileSync(join(gitDir, name), '');

    expect(gitBusy(gitDir)).toBe(true);
  });

  it.each(['rebase-merge', 'rebase-apply'])('is, in the middle of %s', (name) => {
    const { gitDir } = repoWith();
    mkdirSync(join(gitDir, name));

    expect(gitBusy(gitDir)).toBe(true);
  });

  it('is not busy because of its own private index', () => {
    const { gitDir } = repoWith();
    writeFileSync(join(gitDir, 'feega-carry-index'), '');
    writeFileSync(join(gitDir, 'feega-carry-index.lock'), '');

    expect(gitBusy(gitDir)).toBe(false);
  });
});
