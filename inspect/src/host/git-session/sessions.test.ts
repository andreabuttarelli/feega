import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitRepo } from './git-cli';
import { Kind, LeftReason, SessionState, bytesOf, sessions, type Touch } from './sessions';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();

function fixture(git = true) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-sessions-')));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/a.txt'), 'a\n');
  writeFileSync(join(dir, 'src/b.txt'), 'b\n');
  if (git) {
    sh(dir, 'init', '-q', '-b', 'main');
    sh(dir, 'add', '-A');
    sh(dir, 'commit', '-q', '-m', 'first');
  }
  const warned: string[] = [];
  const book = sessions({ repo: gitRepo(dir, ENV), warn: (text) => warned.push(text), now: () => new Date('2026-12-13T10:00:00Z') });
  const file = (path: string) => join(dir, path);
  const write = (path: string, text: string) => writeFileSync(file(path), text);
  const edit = async (path: string, to: string, label = `edit ${path}`, kind = Kind.Edit) => {
    const before = existsSync(file(path)) ? readFileSync(file(path)) : null;
    write(path, to);
    const touch: Touch = { path, before: bytesOf(before?.toString('utf8') ?? ''), after: bytesOf(to) };
    await book.record({ kind, label, files: [touch] });
  };
  const refs = () => sh(dir, 'for-each-ref', '--format=%(refname)', 'refs/feega/sessions').split('\n').filter(Boolean);
  const log = (ref: string) => sh(dir, 'log', '--format=%s', ref).split('\n');

  return { dir, book, warned, edit, write, file, refs, log };
}

describe('sessions', () => {
  it('records each edit as one commit on a session ref and leaves the branch alone', async () => {
    const f = fixture();
    const head = sh(f.dir, 'rev-parse', 'HEAD');

    await f.edit('src/a.txt', 'one\n', 'padding 16px');
    await f.edit('src/a.txt', 'two\n', 'padding 24px');

    const [ref] = f.refs();
    expect(f.refs()).toHaveLength(1);
    expect(ref).toMatch(/^refs\/feega\/sessions\/20261213-100000-/);
    expect(f.log(ref).slice(0, 2)).toEqual(['Feega: padding 24px', 'Feega: padding 16px']);
    expect(sh(f.dir, 'rev-list', '--count', `${head}..${ref}`)).toBe('2');
    expect(sh(f.dir, 'rev-parse', `${ref}~2`)).toBe(head);
    expect(sh(f.dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(sh(f.dir, 'status', '--porcelain')).toBe('M src/a.txt');
  });

  it('records an undo as a new commit with the previous content', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    await f.edit('src/a.txt', 'a\n', 'padding', Kind.Undo);

    const [ref] = f.refs();
    expect(f.log(ref)[0]).toBe('Undo: padding');
    expect(sh(f.dir, 'show', `${ref}:src/a.txt`)).toBe('a');
    expect(sh(f.dir, 'show', `${ref}~1:src/a.txt`)).toBe('one');
  });

  it('counts changes and files for the status bar', async () => {
    const f = fixture();

    expect(await f.book.view()).toMatchObject({ state: SessionState.Idle, branch: 'main', changes: 0, files: 0, canApply: false, canDiscard: false });

    await f.edit('src/a.txt', 'one\n');
    await f.edit('src/b.txt', 'two\n');
    await f.edit('src/b.txt', 'b\n', 'undo', Kind.Undo);

    expect(await f.book.view()).toMatchObject({ state: SessionState.Active, label: 'On Feega session', changes: 1, files: 1, canApply: true, canDiscard: true });
  });

  it('warns once, clearly, about files with uncommitted work of the user, and still edits', async () => {
    const f = fixture();
    f.write('src/a.txt', 'my own edit\n');

    await f.edit('src/a.txt', 'my own edit\nfeega\n');
    await f.edit('src/a.txt', 'my own edit\nfeega2\n');

    expect(f.warned).toHaveLength(1);
    expect(f.warned[0]).toContain('src/a.txt');
    expect(f.warned[0]).toContain('uncommitted');
    expect(readFileSync(f.file('src/a.txt'), 'utf8')).toBe('my own edit\nfeega2\n');
  });

  it('keeps the baseline of a dirty file in its own commit', async () => {
    const f = fixture();
    f.write('src/a.txt', 'my own edit\n');
    await f.edit('src/a.txt', 'my own edit\nfeega\n');

    const [ref] = f.refs();
    expect(f.log(ref)).toContain('Your uncommitted work before Feega: src/a.txt');
    expect(sh(f.dir, 'show', `${ref}~1:src/a.txt`)).toBe('my own edit');
  });

  it('applies the session onto the current branch with a summary and ends it', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n', 'padding 16px');
    await f.edit('src/b.txt', 'two\n', 'color red');
    const head = sh(f.dir, 'rev-parse', 'HEAD');

    const out = await f.book.apply();

    expect(out).toMatchObject({ ok: true, committed: ['src/a.txt', 'src/b.txt'], left: [] });
    expect(sh(f.dir, 'rev-parse', 'HEAD~1')).toBe(head);
    expect(sh(f.dir, 'log', '-1', '--format=%s')).toBe('Feega: 2 changes in 2 files');
    expect(sh(f.dir, 'log', '-1', '--format=%b')).toContain('padding 16px');
    expect(sh(f.dir, 'status', '--porcelain')).toBe('');
    expect(await f.book.view()).toMatchObject({ state: SessionState.Applied, label: 'Applied', canApply: false });
  });

  it('starts a new session on the next edit after Apply', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    await f.book.apply();
    await f.edit('src/a.txt', 'two\n');

    expect(f.refs()).toHaveLength(2);
    expect(await f.book.view()).toMatchObject({ state: SessionState.Active, changes: 1, files: 1 });
  });

  it('never commits the work of the user when applying', async () => {
    const f = fixture();
    f.write('src/a.txt', 'my own edit\n');
    await f.edit('src/a.txt', 'my own edit\nfeega\n');
    await f.edit('src/b.txt', 'feega b\n');

    const out = await f.book.apply();

    expect(out).toMatchObject({ ok: true, committed: ['src/b.txt'], left: [{ path: 'src/a.txt', reason: LeftReason.Dirty }] });
    expect(sh(f.dir, 'show', 'HEAD:src/a.txt')).toBe('a');
    expect(sh(f.dir, 'status', '--porcelain')).toBe('M src/a.txt');
    expect(readFileSync(f.file('src/a.txt'), 'utf8')).toBe('my own edit\nfeega\n');
  });

  it('leaves out a file the user changed after the last Feega edit', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    f.write('src/a.txt', 'one\nand the user typed more\n');

    const out = await f.book.apply();

    expect(out).toMatchObject({ ok: true, committed: [], left: [{ path: 'src/a.txt', reason: LeftReason.Changed }] });
    expect(sh(f.dir, 'rev-list', '--count', 'HEAD')).toBe('1');
  });

  it('leaves out a file whose staged content is the user own', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    sh(f.dir, 'add', 'src/a.txt');

    const out = await f.book.apply();

    expect(out).toMatchObject({ ok: true, left: [{ path: 'src/a.txt', reason: LeftReason.Staged }] });
  });

  it('has nothing to commit for a file the user already committed', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    sh(f.dir, 'commit', '-q', '-am', 'by hand');
    const head = sh(f.dir, 'rev-parse', 'HEAD');

    const out = await f.book.apply();

    expect(out).toMatchObject({ ok: true, committed: [], left: [] });
    expect(sh(f.dir, 'rev-parse', 'HEAD')).toBe(head);
  });

  it('leaves out a file whose committed content moved away from the baseline', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    f.write('src/a.txt', 'someone else\n');
    sh(f.dir, 'commit', '-q', '-am', 'by hand');
    f.write('src/a.txt', 'one\n');

    const out = await f.book.apply();

    expect(out).toMatchObject({ ok: true, committed: [], left: [{ path: 'src/a.txt', reason: LeftReason.Moved }] });
  });

  it('applies onto the branch the user is on now', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    sh(f.dir, 'switch', '-q', '-c', 'other');

    await f.book.apply();

    expect(sh(f.dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('other');
    expect(sh(f.dir, 'show', 'HEAD:src/a.txt')).toBe('one');
    expect(sh(f.dir, 'show', 'main:src/a.txt')).toBe('a');
  });

  it('plans a discard back to the session start and keeps the dirty baseline', async () => {
    const f = fixture();
    f.write('src/a.txt', 'my own edit\n');
    await f.edit('src/a.txt', 'my own edit\nfeega\n');
    await f.edit('src/b.txt', 'feega b\n');

    const plan = await f.book.discardPlan();

    expect(plan.left).toEqual([]);
    expect(plan.restore.map((r) => [r.path, r.after?.toString()])).toEqual([
      ['src/a.txt', 'my own edit\n'],
      ['src/b.txt', 'b\n']
    ]);
    expect(plan.restore.map((r) => r.before?.toString())).toEqual(['my own edit\nfeega\n', 'feega b\n']);
  });

  it('restores a file Feega created to nothing when discarding', async () => {
    const f = fixture();
    await f.edit('src/new.css', '.a { color: red }\n');

    const plan = await f.book.discardPlan();

    expect(plan.restore).toEqual([{ path: 'src/new.css', before: Buffer.from('.a { color: red }\n'), after: null }]);
  });

  it('does not plan a discard over a file the user changed after Feega', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    f.write('src/a.txt', 'one\nuser\n');

    const plan = await f.book.discardPlan();

    expect(plan.restore).toEqual([]);
    expect(plan.left).toEqual([{ path: 'src/a.txt', reason: LeftReason.Changed }]);
  });

  it('records the discard as a commit', async () => {
    const f = fixture();
    await f.edit('src/a.txt', 'one\n');
    await f.edit('src/a.txt', 'a\n', 'Discard all', Kind.Discard);

    const [ref] = f.refs();
    expect(f.log(ref)[0]).toBe('Discard all');
    expect(await f.book.view()).toMatchObject({ files: 0, canApply: false });
  });

  it('warns once and records nothing outside a git repository', async () => {
    const f = fixture(false);

    await f.edit('src/a.txt', 'one\n');
    await f.edit('src/a.txt', 'two\n');

    expect(f.warned).toHaveLength(1);
    expect(f.warned[0]).toContain('not a git repository');
    expect(await f.book.view()).toMatchObject({ state: SessionState.Off, label: 'No git', canApply: false, canDiscard: false });
  });

  it('skips files git ignores', async () => {
    const f = fixture();
    writeFileSync(f.file('.gitignore'), '.env\n');
    sh(f.dir, 'add', '.gitignore');
    sh(f.dir, 'commit', '-q', '-m', 'ignore');
    await f.edit('.env', 'SECRET=1\n');
    await f.edit('src/a.txt', 'one\n');

    const out = await f.book.apply();

    expect(out).toMatchObject({ ok: true, committed: ['src/a.txt'] });
    expect(sh(f.dir, 'ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('.env');
  });

  it('refuses to apply with no session', async () => {
    const f = fixture();

    expect(await f.book.apply()).toMatchObject({ ok: false });
  });

  it('survives a restart through the saved state', async () => {
    const f = fixture();
    const saved: unknown[] = [];
    const first = sessions({ repo: gitRepo(f.dir, ENV), warn: () => undefined, save: (s) => saved.push(s) });
    await first.record({ kind: Kind.Edit, label: 'one', files: [{ path: 'src/a.txt', before: bytesOf('a\n'), after: bytesOf('one\n') }] });
    f.write('src/a.txt', 'one\n');

    const second = sessions({ repo: gitRepo(f.dir, ENV), warn: () => undefined, restored: saved.at(-1) as never });

    expect(await second.view()).toMatchObject({ state: SessionState.Active, changes: 1, files: 1 });
    expect(await second.apply()).toMatchObject({ ok: true, committed: ['src/a.txt'] });
  });
});
