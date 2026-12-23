import { afterEach, describe, expect, it } from 'vitest';
import { HeldReason } from './secrets';
import { SkipReason, snapshotOf } from './snapshot';
import { realRepo, type RealRepo } from './testing/real-repo';

const TOKEN = `ghp_${'x'.repeat(36)}`;
const BOARD = '.feega/boards/home/board.json';

const repos: RealRepo[] = [];

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

function repoWith(files: Record<string, string> = { 'index.html': 'old\n', 'src/app.ts': 'one\n' }) {
  const repo = realRepo(files);
  repos.push(repo);

  return repo;
}

const pathsOf = (repo: RealRepo, commit: string): string[] => repo.sync(['ls-tree', '-r', '--name-only', '-z', commit]).split('\0').filter(Boolean).sort();

const textOf = (repo: RealRepo, commit: string, path: string): string => repo.sync(['show', `${commit}:${path}`]);

describe('a snapshot of the working state of a project', () => {
  it('holds the edit, the new file and the deletion, as the person left them', async () => {
    const repo = repoWith();
    repo.write('index.html', 'new\n');
    repo.write(BOARD, '{"cards":1}\n');
    repo.remove('src/app.ts');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(pathsOf(repo, snap.commit!)).toEqual([BOARD, 'index.html']);
    expect(textOf(repo, snap.commit!, 'index.html')).toBe('new\n');
    expect(snap.changed).toBe(true);
  });

  it('never touches the index, HEAD, the stash or the working tree of the person', async () => {
    const repo = repoWith();
    repo.write('index.html', 'edited\n');
    repo.write('notes.txt', 'untracked\n');
    repo.sync(['add', 'index.html']);
    repo.write('index.html', 'edited again\n');
    const before = { status: repo.sync(['status', '--porcelain=v2']), head: repo.sync(['rev-parse', 'HEAD']), staged: repo.sync(['diff', '--cached']), stash: repo.sync(['stash', 'list']), refs: repo.sync(['for-each-ref']) };

    await snapshotOf(repo.git, { previousTree: null });

    expect({ status: repo.sync(['status', '--porcelain=v2']), head: repo.sync(['rev-parse', 'HEAD']), staged: repo.sync(['diff', '--cached']), stash: repo.sync(['stash', 'list']), refs: repo.sync(['for-each-ref']) }).toEqual(before);
  });

  it('leaves out what the person ignores and what only belongs to the machine', async () => {
    const repo = repoWith({ '.gitignore': 'secret-cache/\n', 'a.txt': 'a\n' });
    repo.write('secret-cache/x.bin', 'x');
    repo.write('node_modules/pkg/index.js', 'x');
    repo.write('.feega/chats/chat-1.jsonl', '{}');
    repo.write(BOARD, 'board\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(pathsOf(repo, snap.commit!)).toEqual([BOARD, '.gitignore', 'a.txt']);
  });

  it('holds back env files, key files and anything that looks like a secret, and says which', async () => {
    const repo = repoWith();
    repo.write('.env', 'A=1\n');
    repo.write('deploy.key', 'k\n');
    repo.write('notes.md', `token ${TOKEN}\n`);
    repo.write(BOARD, 'board\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(pathsOf(repo, snap.commit!)).toEqual([BOARD, 'index.html', 'src/app.ts']);
    expect(snap.held.sort((a, b) => a.path.localeCompare(b.path))).toEqual([
      { path: '.env', reason: HeldReason.EnvFile },
      { path: 'deploy.key', reason: HeldReason.KeyFile },
      { path: 'notes.md', reason: HeldReason.Content }
    ]);
  });

  it('keeps the repository version of a tracked secret file when the person edits it', async () => {
    const repo = repoWith({ '.env': 'A=1\n', 'a.txt': 'a\n' });
    repo.write('.env', 'A=2\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(textOf(repo, snap.commit!, '.env')).toBe('A=1\n');
    expect(snap.held.map((held) => held.path)).toEqual(['.env']);
  });

  it('keeps paths with spaces and accents', async () => {
    const repo = repoWith();
    repo.write('società/il mio file.txt', 'ciao\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(pathsOf(repo, snap.commit!)).toContain('società/il mio file.txt');
  });
});

describe('what a snapshot skips, with a note', () => {
  it('keeps a submodule exactly as the repository has it, and says it was skipped', async () => {
    const inner = repoWith({ 'lib.txt': 'lib\n' });
    const repo = repoWith({ 'a.txt': 'a\n' });
    repo.sync(['-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', inner.dir, 'vendor/lib']);
    repo.commit('Add the submodule');
    const pinned = repo.sync(['rev-parse', 'HEAD:vendor/lib']).trim();
    repo.write('vendor/lib/lib.txt', 'edited inside the submodule\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(repo.sync(['rev-parse', `${snap.commit}:vendor/lib`]).trim()).toBe(pinned);
    expect(snap.skipped).toEqual([{ path: 'vendor/lib', why: SkipReason.Submodule }]);
  });

  it('does not send a submodule the repository does not have yet', async () => {
    const inner = repoWith({ 'lib.txt': 'lib\n' });
    const repo = repoWith({ 'a.txt': 'a\n' });
    repo.sync(['-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', inner.dir, 'vendor/lib']);

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(pathsOf(repo, snap.commit!)).not.toContain('vendor/lib');
    expect(snap.skipped.map((skip) => skip.path)).toEqual(['vendor/lib']);
  });

  it('keeps a file under git lfs as the repository has it, and says it was skipped', async () => {
    const repo = repoWith({ '.gitattributes': '*.psd filter=lfs diff=lfs merge=lfs -text\n', 'art.psd': 'pointer v1\n' });
    repo.write('art.psd', 'a very large binary, edited\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(textOf(repo, snap.commit!, 'art.psd')).toBe('pointer v1\n');
    expect(snap.skipped).toEqual([{ path: 'art.psd', why: SkipReason.Lfs }]);
  });
});

describe('snapshots in a row', () => {
  it('says nothing changed when the tree is the one it saw last', async () => {
    const repo = repoWith();
    repo.write(BOARD, 'board\n');
    const first = await snapshotOf(repo.git, { previousTree: null });

    const again = await snapshotOf(repo.git, { previousTree: first.tree });

    expect(again.changed).toBe(false);
    expect(again.commit).toBeNull();
    expect(again.tree).toBe(first.tree);
  });

  it('follows a branch switch and a rebase: the snapshot is always the working tree', async () => {
    const repo = repoWith();
    await snapshotOf(repo.git, { previousTree: null });
    repo.sync(['checkout', '-q', '-b', 'other']);
    repo.write('other.txt', 'other\n');
    repo.commit('On the other branch');
    repo.sync(['checkout', '-q', 'main']);
    repo.write('main-only.txt', 'main\n');
    repo.write(BOARD, 'board\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(pathsOf(repo, snap.commit!)).toEqual([BOARD, 'index.html', 'main-only.txt', 'src/app.ts']);
  });

  it('works on a repository with no commit yet', async () => {
    const repo = repoWith({});
    repo.write('a.txt', 'a\n');

    const snap = await snapshotOf(repo.git, { previousTree: null });

    expect(pathsOf(repo, snap.commit!)).toEqual(['a.txt']);
  });

  it('is fast on a repository of thousands of files once the private index is warm', async () => {
    const repo = repoWith(Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`src/dir${i % 30}/file${i}.ts`, `export const n = ${i};\n`])));
    await snapshotOf(repo.git, { previousTree: null });
    repo.write('src/dir1/file1.ts', 'edited\n');

    const started = Date.now();
    await snapshotOf(repo.git, { previousTree: null });

    expect(Date.now() - started).toBeLessThan(1500);
  });
});
