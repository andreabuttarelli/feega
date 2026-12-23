import { afterEach, describe, expect, it } from 'vitest';
import { githubBase, payloadOf } from './payload';
import { snapshotOf } from './snapshot';
import { realRepo, type RealRepo } from './testing/real-repo';
import { parseSnapshot } from './wire';

const BOARD = '.feega/boards/home/board.json';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe, 0x0d, 0x0a]);

const repos: RealRepo[] = [];

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

function repoWith(files: Record<string, string>) {
  const repo = realRepo(files);
  repos.push(repo);

  return repo;
}

async function payloadFor(repo: RealRepo, base: string) {
  const snap = await snapshotOf(repo.git, { previousTree: null });

  return payloadOf(repo.git, { project: 'p1', place: 'laptop-1', base, tree: snap.tree });
}

describe('what a computer sends for a snapshot', () => {
  it('carries the edits, the new files and the deletions against the base GitHub has', async () => {
    const repo = repoWith({ 'index.html': 'old\n', 'src/app.ts': 'one\n', 'keep.txt': 'same\n' });
    const base = repo.sync(['rev-parse', 'HEAD']).trim();
    repo.write('index.html', 'new\n');
    repo.write(BOARD, 'board\n');
    repo.remove('src/app.ts');

    const body = await payloadFor(repo, base);

    expect(body.files.map((file) => file.path).sort()).toEqual([BOARD, 'index.html', 'src/app.ts']);
    expect(body.files.find((file) => file.path === 'src/app.ts')).toEqual({ path: 'src/app.ts', deleted: true });
    expect(Buffer.from((body.files.find((file) => file.path === 'index.html') as { base64: string }).base64, 'base64').toString()).toBe('new\n');
  });

  it('keeps binary files byte for byte', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });
    const base = repo.sync(['rev-parse', 'HEAD']).trim();
    repo.write('logo.png', PNG);

    const body = await payloadFor(repo, base);

    expect(Buffer.from((body.files[0] as { base64: string }).base64, 'base64').equals(PNG)).toBe(true);
  });

  it('is what the server accepts', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });
    const base = repo.sync(['rev-parse', 'HEAD']).trim();
    repo.write(BOARD, 'board\n');

    expect(parseSnapshot(await payloadFor(repo, base))).toMatchObject({ project: 'p1', place: 'laptop-1', base });
  });

  it('measures from the newest commit GitHub already has, not from local commits it has not seen', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });
    const pushed = repo.sync(['rev-parse', 'HEAD']).trim();
    repo.sync(['update-ref', 'refs/remotes/origin/main', pushed]);
    repo.write('local.txt', 'committed here, not pushed\n');
    repo.commit('Local work');
    repo.write(BOARD, 'board\n');

    const base = await githubBase(repo.git, 'main');
    const body = await payloadFor(repo, base!);

    expect(base).toBe(pushed);
    expect(body.files.map((file) => file.path).sort()).toEqual([BOARD, 'local.txt']);
  });

  it('has no base when the repository was never pushed', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });

    expect(await githubBase(repo.git, 'main')).toBeNull();
  });
});
