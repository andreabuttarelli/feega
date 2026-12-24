import { afterEach, describe, expect, it } from 'vitest';
import { isWork, watchWork } from './watch';
import { realRepo, type RealRepo } from './testing/real-repo';

const WAIT_MS = 20;
const WAIT_TRIES = 150;
const repos: RealRepo[] = [];

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

describe('what counts as the work of a person', () => {
  it('leaves out git, installed packages and build output', () => {
    expect(['.git/index', 'node_modules/x/index.js', 'dist/a.js', 'apps/web/.next/cache'].some(isWork)).toBe(false);
    expect(['src/a.ts', '.feega/boards/home/board.json', 'public/logo.png'].every(isWork)).toBe(true);
  });

  it('tells when a board file changes, which a source-only watcher would miss', async () => {
    const repo = realRepo({ 'a.txt': 'a\n' });
    repos.push(repo);
    let calls = 0;
    const watching = watchWork(repo.dir, () => (calls += 1));

    for (let tries = 0; calls === 0 && tries < WAIT_TRIES; tries++) {
      repo.write('.feega/boards/home/board.json', `{"try":${tries}}\n`);
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }
    watching.dispose();

    expect(calls).toBeGreaterThan(0);
  });
});
