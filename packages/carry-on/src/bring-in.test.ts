import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Do, Keep, bringIn, keepOne, planBringIn, sentenceOf, undoBringIn } from './bring-in';
import { realRepo, type RealRepo } from './testing/real-repo';

const NOW = Date.UTC(2026, 11, 23, 19, 0, 0);
const BOARD = '.feega/boards/home/board.json';
const repos: RealRepo[] = [];

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

const word = (repo: RealRepo, path: string) => readFileSync(join(repo.dir, path), 'utf8');

function world(files: Record<string, string>) {
  const repo = realRepo(files);
  repos.push(repo);
  const base = repo.sync(['rev-parse', 'HEAD']).trim();

  const incomingWith = (edits: Record<string, string | null>) => {
    repo.sync(['checkout', '-q', '--detach', base]);
    Object.entries(edits).forEach(([path, text]) => (text === null ? repo.remove(path) : repo.write(path, text)));
    const sha = repo.commit('Cloud work');
    repo.sync(['checkout', '-q', 'main']);

    return sha;
  };

  const ask = (incoming: string) => ({ git: repo.git, cwd: repo.dir, base, incoming, from: 'Cloud', nowMs: NOW });

  return { repo, base, incomingWith, ask };
}

describe('bringing work from Cloud to this computer', () => {
  it('applies what changed there to files that are untouched here, and leaves the rest', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n', 'b.txt': 'b\n', 'c.txt': 'c\n' });
    const incoming = incomingWith({ 'a.txt': 'a cloud\n', 'new.txt': 'new\n', 'b.txt': null });
    repo.write('c.txt', 'c here\n');

    const done = await bringIn(ask(incoming));

    expect(word(repo, 'a.txt')).toBe('a cloud\n');
    expect(word(repo, 'new.txt')).toBe('new\n');
    expect(existsSync(join(repo.dir, 'b.txt'))).toBe(false);
    expect(word(repo, 'c.txt')).toBe('c here\n');
    expect(done.items.map((item) => [item.path, item.do]).sort()).toEqual([['a.txt', Do.Write], ['b.txt', Do.Remove], ['new.txt', Do.Write]]);
  });

  it('shows what it would do without touching a file or writing a record', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n' });
    const incoming = incomingWith({ 'a.txt': 'a cloud\n' });

    const plan = await planBringIn(ask(incoming));

    expect(plan.map((item) => item.path)).toEqual(['a.txt']);
    expect(word(repo, 'a.txt')).toBe('a\n');
    expect(repo.sync(['for-each-ref', 'refs/feega/undo']).trim()).toBe('');
  });

  it('writes the record of what was there before touching anything, and undoes from it', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n', 'b.txt': 'b\n' });
    const incoming = incomingWith({ 'a.txt': 'a cloud\n', 'new.txt': 'new\n', 'b.txt': null });

    const done = await bringIn(ask(incoming));

    expect(done.undoRef).toBe(`refs/feega/undo/${NOW}`);
    expect(repo.sync(['show', `${done.undoRef}:a.txt`])).toBe('a\n');
    expect(repo.sync(['show', `${done.undoRef}:b.txt`])).toBe('b\n');

    const restored = await undoBringIn({ git: repo.git, cwd: repo.dir, undoRef: done.undoRef! });

    expect(word(repo, 'a.txt')).toBe('a\n');
    expect(word(repo, 'b.txt')).toBe('b\n');
    expect(existsSync(join(repo.dir, 'new.txt'))).toBe(false);
    expect(restored.restored.sort()).toEqual(['a.txt', 'b.txt', 'new.txt']);
    expect(restored.changedSince).toEqual([]);
  });

  it('keeps the file as it is here and puts theirs next to it when both changed', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n' });
    const incoming = incomingWith({ 'a.txt': 'a cloud\n' });
    repo.write('a.txt', 'a here\n');

    const done = await bringIn(ask(incoming));

    expect(word(repo, 'a.txt')).toBe('a here\n');
    expect(word(repo, 'a.from-cloud.txt')).toBe('a cloud\n');
    expect(done.items).toEqual([expect.objectContaining({ path: 'a.txt', do: Do.Side, target: 'a.from-cloud.txt' })]);
    expect(sentenceOf(done.items[0], 'Cloud')).toContain('Yours stays');

    await undoBringIn({ git: repo.git, cwd: repo.dir, undoRef: done.undoRef! });

    expect(existsSync(join(repo.dir, 'a.from-cloud.txt'))).toBe(false);
    expect(word(repo, 'a.txt')).toBe('a here\n');
  });

  it('keeps a file changed here that Cloud deleted, and says so', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n' });
    const incoming = incomingWith({ 'a.txt': null });
    repo.write('a.txt', 'a here\n');

    const done = await bringIn(ask(incoming));

    expect(word(repo, 'a.txt')).toBe('a here\n');
    expect(done.items).toEqual([expect.objectContaining({ path: 'a.txt', do: Do.Keep })]);
    expect(done.undoRef).toBeNull();
  });

  it('does nothing when this computer already has what Cloud has', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n' });
    const incoming = incomingWith({ 'a.txt': 'same\n' });
    repo.write('a.txt', 'same\n');

    const done = await bringIn(ask(incoming));

    expect(done.items).toEqual([]);
    expect(done.undoRef).toBeNull();
  });

  it('joins a board changed in both places when the changes do not meet', async () => {
    const board = (cards: unknown[]) => `${JSON.stringify({ name: 'Home', cards })}\n`;
    const { repo, incomingWith, ask } = world({ [BOARD]: board([{ id: 'x', text: 'one' }]) });
    const incoming = incomingWith({ [BOARD]: board([{ id: 'x', text: 'one' }, { id: 'cloud', text: 'c' }]) });
    repo.write(BOARD, board([{ id: 'x', text: 'one' }, { id: 'here', text: 'h' }]));

    const done = await bringIn(ask(incoming));

    expect(JSON.parse(word(repo, BOARD)).cards.map((card: { id: string }) => card.id)).toEqual(['x', 'here', 'cloud']);
    expect(done.items).toEqual([expect.objectContaining({ path: BOARD, do: Do.Merge })]);

    await undoBringIn({ git: repo.git, cwd: repo.dir, undoRef: done.undoRef! });

    expect(JSON.parse(word(repo, BOARD)).cards.map((card: { id: string }) => card.id)).toEqual(['x', 'here']);
  });

  it('keeps two named boards when the changes of both meet', async () => {
    const board = (text: string) => `${JSON.stringify({ name: 'Home', cards: [{ id: 'x', text }] })}\n`;
    const { repo, incomingWith, ask } = world({ [BOARD]: board('one') });
    const incoming = incomingWith({ [BOARD]: board('cloud') });
    repo.write(BOARD, board('here'));

    const done = await bringIn(ask(incoming));

    expect(JSON.parse(word(repo, BOARD)).name).toBe('Home');
    expect(JSON.parse(word(repo, '.feega/boards/home-from-cloud/board.json')).name).toBe('Home (Cloud)');
    expect(done.items).toEqual([expect.objectContaining({ path: BOARD, do: Do.Side, target: '.feega/boards/home-from-cloud/board.json' })]);
  });

  it('does not undo a file the person changed after the bring-in', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n', 'b.txt': 'b\n' });
    const incoming = incomingWith({ 'a.txt': 'a cloud\n', 'b.txt': 'b cloud\n' });
    const done = await bringIn(ask(incoming));
    repo.write('a.txt', 'a edited after\n');

    const undone = await undoBringIn({ git: repo.git, cwd: repo.dir, undoRef: done.undoRef! });

    expect(word(repo, 'a.txt')).toBe('a edited after\n');
    expect(word(repo, 'b.txt')).toBe('b\n');
    expect(undone).toEqual({ restored: ['b.txt'], changedSince: ['a.txt'] });
  });

  it('keeps the version here when asked, and drops the other next to it', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n' });
    const incoming = incomingWith({ 'a.txt': 'a cloud\n' });
    repo.write('a.txt', 'a here\n');
    await bringIn(ask(incoming));

    const undoRef = await keepOne({ git: repo.git, cwd: repo.dir, path: 'a.txt', copy: 'a.from-cloud.txt', keep: Keep.Here, nowMs: NOW });

    expect(word(repo, 'a.txt')).toBe('a here\n');
    expect(existsSync(join(repo.dir, 'a.from-cloud.txt'))).toBe(false);
    expect(undoRef).toBeNull();
  });

  it('keeps the other version when asked, with a record to go back', async () => {
    const { repo, incomingWith, ask } = world({ 'a.txt': 'a\n' });
    const incoming = incomingWith({ 'a.txt': 'a cloud\n' });
    repo.write('a.txt', 'a here\n');
    await bringIn(ask(incoming));

    const undoRef = await keepOne({ git: repo.git, cwd: repo.dir, path: 'a.txt', copy: 'a.from-cloud.txt', keep: Keep.There, nowMs: NOW });

    expect(word(repo, 'a.txt')).toBe('a cloud\n');
    expect(existsSync(join(repo.dir, 'a.from-cloud.txt'))).toBe(false);

    await undoBringIn({ git: repo.git, cwd: repo.dir, undoRef: undoRef! });

    expect(word(repo, 'a.txt')).toBe('a here\n');
    expect(word(repo, 'a.from-cloud.txt')).toBe('a cloud\n');
  });

  it('never touches a path that is not a plain file inside the project', async () => {
    const { repo } = world({ 'a.txt': 'a\n' });

    expect(await keepOne({ git: repo.git, cwd: repo.dir, path: '../outside.txt', copy: 'x.from-cloud.txt', keep: Keep.There, nowMs: NOW })).toBeNull();
  });
});
