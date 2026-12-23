import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { APP_DIR, OLD_ARCHIVE, RESTORED_FILE, restoreScript } from './bootstrap';
import { COPY_TTL_MS, copyIsNewest } from './copy';
import { emptySaved, freshAutosave } from './autosave';

const MACHINE_ROOT = '/vercel';
const T0 = Date.UTC(2026, 11, 23, 18, 0);

const dirs: string[] = [];

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function machine() {
  const root = mkdtempSync(join(tmpdir(), 'feega-restore-'));
  dirs.push(root);
  const app = join(root, APP_DIR.slice(MACHINE_ROOT.length + 1));
  mkdirSync(app, { recursive: true });

  const put = (base: string, files: Record<string, string>) =>
    Object.entries(files).forEach(([path, text]) => {
      mkdirSync(dirname(join(base, path)), { recursive: true });
      writeFileSync(join(base, path), text);
    });

  const pack = (name: string, files: Record<string, string>, wrapped = false) => {
    const folder = join(root, `${name}-tree`);
    put(wrapped ? join(folder, 'repo-abc') : folder, files);
    const archive = join(root, `${name}.tgz`);
    execFileSync('tar', ['czf', archive, '-C', folder, wrapped ? 'repo-abc' : '.']);

    return archive;
  };

  const run = (script: string) => execFileSync('bash', ['-c', script.replaceAll(MACHINE_ROOT, root)], { encoding: 'utf8' });
  const read = (path: string) => readFileSync(join(app, path), 'utf8');

  return { root, app, put, pack, run, read };
}

describe('restoring the private copy on a rebuilt machine', () => {
  it('puts back what the copy holds that the repository does not', () => {
    const m = machine();
    m.put(m.app, { 'src/app.ts': 'one', '.feega/boards/home/board.json': 'old' });
    const copy = m.pack('copy', { 'src/app.ts': 'one', '.feega/boards/home/board.json': 'board', '.feega/flows/a.json': 'flow' });

    m.run(restoreScript(`file://${copy}`, null));

    expect(m.read('.feega/boards/home/board.json')).toBe('board');
    expect(m.read('.feega/flows/a.json')).toBe('flow');
    expect(m.read('src/app.ts')).toBe('one');
  });

  it('lists what it restored, so the machine does not call it its own work', () => {
    const m = machine();
    m.put(m.app, { 'a.txt': 'one' });
    const copy = m.pack('copy', { 'a.txt': 'two', 'b.txt': 'new' });

    m.run(restoreScript(`file://${copy}`, null));

    expect(readFileSync(join(m.root, RESTORED_FILE.slice(MACHINE_ROOT.length + 1)), 'utf8').split('\n').filter(Boolean).sort()).toEqual(['a.txt', 'b.txt']);
  });

  it('keeps what GitHub changed since, when the copy did not touch it', () => {
    const m = machine();
    m.put(m.app, { 'a.txt': 'github moved on', 'b.txt': 'board v1' });
    const old = m.pack('old', { 'a.txt': 'one', 'b.txt': 'board v1' }, true);
    const copy = m.pack('copy', { 'a.txt': 'one', 'b.txt': 'board v2' });

    m.run(restoreScript(`file://${copy}`, `cp ${old} ${OLD_ARCHIVE}`));

    expect(m.read('a.txt')).toBe('github moved on');
    expect(m.read('b.txt')).toBe('board v2');
  });

  it('keeps both when GitHub and the copy changed the same file', () => {
    const m = machine();
    m.put(m.app, { 'a.txt': 'github version' });
    const old = m.pack('old', { 'a.txt': 'one' }, true);
    const copy = m.pack('copy', { 'a.txt': 'my version' });

    m.run(restoreScript(`file://${copy}`, `cp ${old} ${OLD_ARCHIVE}`));

    expect(m.read('a.txt')).toBe('my version');
    expect(m.read('a.from-github.txt')).toBe('github version');
  });

  it('does not bring back a file the copy never held', () => {
    const m = machine();
    m.put(m.app, { 'keep.txt': 'github' });
    const copy = m.pack('copy', { 'other.txt': 'x' });

    m.run(restoreScript(`file://${copy}`, null));

    expect(existsSync(join(m.app, 'keep.txt'))).toBe(true);
  });
});

describe('which copy a reopen starts from', () => {
  const saved = (over: Partial<ReturnType<typeof emptySaved>>) => ({ ...emptySaved('org', 'base0', T0), ...over });
  const copyAt = (createdMs: number) => ({ path: 'p', expiresAtMs: createdMs + COPY_TTL_MS });

  it('is the copy when GitHub never got a save', () => {
    expect(copyIsNewest(saved({ copy: copyAt(T0 + 1000) }))).toBe(true);
  });

  it('is the autosave ref when it is newer than the copy', () => {
    const autosave = { ...freshAutosave(null, T0), savedAtMs: T0 + 5000 };

    expect(copyIsNewest(saved({ lastSha: 'abc', autosave, copy: copyAt(T0 + 1000) }))).toBe(false);
  });

  it('is the copy when it is newer than the autosave ref', () => {
    const autosave = { ...freshAutosave(null, T0), savedAtMs: T0 + 1000 };

    expect(copyIsNewest(saved({ lastSha: 'abc', autosave, copy: copyAt(T0 + 5000) }))).toBe(true);
  });

  it('is nothing when there is no copy', () => {
    expect(copyIsNewest(saved({}))).toBe(false);
  });
});
