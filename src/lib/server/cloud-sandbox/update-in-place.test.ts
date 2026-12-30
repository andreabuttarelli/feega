import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { APP_DIR, MACHINE_MADE_FILE, changesProbe } from './bootstrap';
import { Clashed } from './clash';
import { UPDATE_DELTA_FILE, UPDATE_FETCH_FAILED, UPDATE_NEW_ARCHIVE, UPDATE_OLD_ARCHIVE, UPDATE_OLD_SHAS, deltaScript, reinstallScript, reportOf, treeUpdateScript, updateScript } from './update-in-place';

const MACHINE_ROOT = '/vercel';
const BASELINE = '/vercel/.feega-baseline';

const dirs: string[] = [];

enum Fetch {
  Archives = 'two archives',
  Delta = 'a delta of the changed files'
}

const blobSha = (text: string) => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0${text}`).digest('hex');

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function machine(how: Fetch = Fetch.Archives) {
  const root = mkdtempSync(join(tmpdir(), 'feega-update-'));
  dirs.push(root);
  const at = (path: string) => path.replace(MACHINE_ROOT, root);
  const app = at(APP_DIR);
  mkdirSync(app, { recursive: true });

  const put = (base: string, files: Record<string, string>) =>
    Object.entries(files).forEach(([path, text]) => {
      mkdirSync(dirname(join(base, path)), { recursive: true });
      writeFileSync(join(base, path), text);
    });

  const pack = (name: string, files: Record<string, string>) => {
    const folder = join(root, `${name}-tree`);
    put(join(folder, 'repo-abc'), files);
    const archive = join(root, `${name}.tgz`);
    execFileSync('tar', ['czf', archive, '-C', folder, 'repo-abc']);

    return archive;
  };

  const viaDelta = (from: Record<string, string>, to: Record<string, string> | null) => {
    const file = join(root, 'delta.json');
    const paths = [...new Set([...Object.keys(from), ...Object.keys(to ?? {})])];
    const changed = paths.filter((path) => from[path] !== to?.[path]);
    const delta = {
      before: Object.fromEntries(changed.filter((path) => path in from).map((path) => [path, blobSha(from[path])])),
      files: changed.filter((path) => to && path in to).map((path) => ({ path, exec: false, content: Buffer.from((to as Record<string, string>)[path]).toString('base64') }))
    };
    writeFileSync(file, JSON.stringify(delta));

    return deltaScript({ fetchDelta: to ? `cp ${file} ${UPDATE_DELTA_FILE}` : 'false' });
  };

  const viaArchives = (from: Record<string, string>, to: Record<string, string> | null) => {
    const old = pack('old', from);
    const next = to ? pack('new', to) : null;

    return updateScript({ fetchOld: `cp ${old} ${UPDATE_OLD_ARCHIVE}`, fetchNew: next ? `cp ${next} ${UPDATE_NEW_ARCHIVE}` : 'false' });
  };

  const update = (from: Record<string, string>, to: Record<string, string> | null) => {
    const script = how === Fetch.Delta ? viaDelta(from, to) : viaArchives(from, to);
    const done = spawnSync('bash', ['-c', script.replaceAll(MACHINE_ROOT, root)], { encoding: 'utf8' });

    return { code: done.status, report: reportOf(done.stdout) };
  };

  const read = (path: string) => readFileSync(join(app, path), 'utf8');
  const has = (path: string) => existsSync(join(app, path));

  return { root, app, at, put, update, read, has };
}

describe.each([Fetch.Archives, Fetch.Delta])('bringing what GitHub changed into the disk the machine kept, from %s', (how) => {
  it('writes the files GitHub changed or added, and leaves the rest of the disk alone', () => {
    const m = machine(how);
    m.put(m.app, { 'a.txt': 'one', 'same.txt': 'same', 'node_modules/x/index.js': 'dep', '.next/cache': 'warm' });

    const { code, report } = m.update({ 'a.txt': 'one', 'same.txt': 'same' }, { 'a.txt': 'two', 'same.txt': 'same', 'b.txt': 'new' });

    expect(code).toBe(0);
    expect([m.read('a.txt'), m.read('b.txt'), m.read('same.txt')]).toEqual(['two', 'new', 'same']);
    expect([m.read('node_modules/x/index.js'), m.read('.next/cache')]).toEqual(['dep', 'warm']);
    expect(report?.clashes).toEqual([]);
  });

  it('keeps what the person changed when GitHub did not touch it', () => {
    const m = machine(how);
    m.put(m.app, { 'a.txt': 'mine', 'b.txt': 'one' });

    m.update({ 'a.txt': 'one', 'b.txt': 'one' }, { 'a.txt': 'one', 'b.txt': 'two' });

    expect(m.read('a.txt')).toBe('mine');
    expect(m.read('b.txt')).toBe('two');
  });

  it('keeps both when GitHub and the person changed the same file, the person first', () => {
    const m = machine(how);
    m.put(m.app, { 'src/a.ts': 'mine', 'README': 'mine too' });

    const { report } = m.update({ 'src/a.ts': 'one', 'README': 'one' }, { 'src/a.ts': 'theirs', 'README': 'theirs too' });

    expect([m.read('src/a.ts'), m.read('src/a.from-github.ts')]).toEqual(['mine', 'theirs']);
    expect([m.read('README'), m.read('README.from-github')]).toEqual(['mine too', 'theirs too']);
    expect(report?.clashes).toEqual(expect.arrayContaining([{ path: 'src/a.ts', copy: 'src/a.from-github.ts', what: Clashed.BothChanged }]));
  });

  it('removes a file GitHub deleted when the person never touched it, and keeps it when they did', () => {
    const m = machine(how);
    m.put(m.app, { 'gone.txt': 'one', 'edited.txt': 'mine', 'keep.txt': 'k' });

    const { report } = m.update({ 'gone.txt': 'one', 'edited.txt': 'one', 'keep.txt': 'k' }, { 'keep.txt': 'k' });

    expect(m.has('gone.txt')).toBe(false);
    expect(m.read('edited.txt')).toBe('mine');
    expect(report?.clashes).toEqual([{ path: 'edited.txt', copy: null, what: Clashed.DeletedOnGithub }]);
  });

  it('follows a rename on GitHub, and keeps the person edit of the old name', () => {
    const m = machine(how);
    m.put(m.app, { 'old/a.ts': 'one', 'old/b.ts': 'mine' });

    m.update({ 'old/a.ts': 'one', 'old/b.ts': 'one' }, { 'new/a.ts': 'one', 'new/b.ts': 'one' });

    expect([m.has('old/a.ts'), m.read('new/a.ts')]).toEqual([false, 'one']);
    expect([m.read('old/b.ts'), m.read('new/b.ts')]).toEqual(['mine', 'one']);
  });

  it('gives GitHub back a file the person deleted when GitHub changed it since', () => {
    const m = machine(how);
    m.put(m.app, { 'b.txt': 'one' });

    const { report } = m.update({ 'a.txt': 'one', 'b.txt': 'one' }, { 'a.txt': 'two', 'b.txt': 'one' });

    expect(m.read('a.txt')).toBe('two');
    expect(report?.clashes).toEqual([{ path: 'a.txt', copy: null, what: Clashed.DeletedHere }]);
  });

  it('touches nothing and says so when the new version cannot be fetched', () => {
    const m = machine(how);
    m.put(m.app, { 'a.txt': 'mine' });

    const { code } = m.update({ 'a.txt': 'one' }, null);

    expect(code).toBe(UPDATE_FETCH_FAILED);
    expect(m.read('a.txt')).toBe('mine');
  });

  it('gives the same disk when it runs twice, so a run cut short is safe to repeat', () => {
    const m = machine(how);
    m.put(m.app, { 'a.txt': 'mine', 'b.txt': 'one' });
    const from = { 'a.txt': 'one', 'b.txt': 'one' };
    const to = { 'a.txt': 'theirs', 'b.txt': 'two' };

    m.update(from, to);
    const again = m.update(from, to);

    expect([m.read('a.txt'), m.read('a.from-github.txt'), m.read('b.txt')]).toEqual(['mine', 'theirs', 'two']);
    expect(m.has('a.from-github-2.txt')).toBe(false);
    expect(again.report?.written).toEqual([]);
  });

  it('does not count what it wrote as the person own change', () => {
    const m = machine(how);
    m.put(m.app, { 'a.txt': 'one', 'mine.txt': 'one' });
    execFileSync('git', ['init', '-q'], { cwd: m.app });
    writeFileSync(m.at(BASELINE), '');
    writeFileSync(m.at(MACHINE_MADE_FILE), '');
    execFileSync('sleep', ['1']);

    m.update({ 'a.txt': 'one', 'mine.txt': 'one' }, { 'a.txt': 'two', 'mine.txt': 'one' });
    const unsaved = () => execFileSync('bash', ['-c', changesProbe().replaceAll(MACHINE_ROOT, m.root)], { encoding: 'utf8' }).trim();

    expect(unsaved()).toBe('0');

    writeFileSync(join(m.app, 'mine.txt'), 'edited');

    expect(unsaved()).toBe('1');
  });
});

describe.each([Fetch.Archives, Fetch.Delta])('what must be installed again after an update, from %s', (how) => {
  it('names the folder of the lockfile when a lockfile or a package.json changed', () => {
    const m = machine(how);
    m.put(m.app, { 'package.json': '{"a":1}', 'package-lock.json': '1', 'node_modules/.keep': '', 'apps/web/package.json': '{}', 'apps/web/src/a.ts': 'x', 'other/package.json': '{}', 'other/yarn.lock': '1', 'other/node_modules/.keep': '' });

    const { report } = m.update(
      { 'package.json': '{"a":1}', 'package-lock.json': '1', 'apps/web/package.json': '{}', 'apps/web/src/a.ts': 'x', 'other/package.json': '{}', 'other/yarn.lock': '1' },
      { 'package.json': '{"a":1}', 'package-lock.json': '1', 'apps/web/package.json': '{"b":2}', 'apps/web/src/a.ts': 'y', 'other/package.json': '{}', 'other/yarn.lock': '2' }
    );

    expect(report?.installDirs.sort()).toEqual(['.', 'other']);
  });

  it('leaves a folder alone when nothing was ever installed there, as the app does not need it', () => {
    const m = machine(how);
    m.put(m.app, { 'landing/package.json': '{}', 'landing/package-lock.json': '1', 'landing/node_modules/.keep': '', 'inspect/package.json': '{}', 'inspect/package-lock.json': '1', 'package.json': '{}', 'package-lock.json': '1' });
    const files = { 'landing/package.json': '{}', 'landing/package-lock.json': '1', 'inspect/package.json': '{}', 'inspect/package-lock.json': '1', 'package.json': '{}', 'package-lock.json': '1' };

    const { report } = m.update(files, { ...files, 'landing/package-lock.json': '2', 'inspect/package-lock.json': '2', 'package-lock.json': '2' });

    expect(report?.installDirs).toEqual(['landing']);
  });

  it('asks for no install when only source files changed', () => {
    const m = machine(how);
    m.put(m.app, { 'package.json': '{}', 'package-lock.json': '1', 'src/a.ts': 'x' });

    const { report } = m.update({ 'package.json': '{}', 'package-lock.json': '1', 'src/a.ts': 'x' }, { 'package.json': '{}', 'package-lock.json': '1', 'src/a.ts': 'y' });

    expect(report?.installDirs).toEqual([]);
  });

  it('installs in place with the manager of each lockfile, never after removing node_modules', () => {
    const script = reinstallScript(['.', 'other']);

    expect(script).toContain('npm install');
    expect(script).not.toMatch(/rm -rf[^\n]*node_modules/);
    expect(script).not.toContain('npm ci');
  });
});

describe('comparing the two-archive merge and the old-tree sha map merge', () => {
  const bytesSha = (bytes: Buffer) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

  const runFixture = (mode: 'archives' | 'tree') => {
    const root = mkdtempSync(join(tmpdir(), 'feega-parity-'));
    dirs.push(root);
    const at = (path: string) => path.replace(MACHINE_ROOT, root);
    const app = at(APP_DIR);
    mkdirSync(app, { recursive: true });

    const binaryOld = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe]);
    const binaryNew = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0d, 0x0a, 0xff]);
    const from: Record<string, Buffer> = {
      'edited.txt': Buffer.from('one\n'),
      'clash.txt': Buffer.from('base\n'),
      'deleted.txt': Buffer.from('gone\n'),
      'deleted-clash.txt': Buffer.from('base\n'),
      'kept.txt': Buffer.from('same\n'),
      'asset.bin': binaryOld
    };
    const to: Record<string, Buffer> = {
      'edited.txt': Buffer.from('two\n'),
      'clash.txt': Buffer.from('theirs\n'),
      'new.txt': Buffer.from('created\n'),
      'kept.txt': Buffer.from('same\n'),
      'asset.bin': binaryNew
    };
    const disk: Record<string, Buffer> = {
      ...from,
      'clash.txt': Buffer.from('mine\n'),
      'deleted-clash.txt': Buffer.from('mine\n')
    };

    const put = (base: string, files: Record<string, Buffer>) =>
      Object.entries(files).forEach(([path, data]) => {
        mkdirSync(dirname(join(base, path)), { recursive: true });
        writeFileSync(join(base, path), data);
      });
    const pack = (name: string, files: Record<string, Buffer>) => {
      const folder = join(root, `${name}-tree`);
      put(join(folder, 'repo-abc'), files);
      const archive = join(root, `${name}.tgz`);
      execFileSync('tar', ['czf', archive, '-C', folder, 'repo-abc']);

      return archive;
    };

    put(app, disk);
    const next = pack('new', to);
    let script: string;
    if (mode === 'archives') {
      const old = pack('old', from);
      script = updateScript({ fetchOld: `cp ${old} ${UPDATE_OLD_ARCHIVE}`, fetchNew: `cp ${next} ${UPDATE_NEW_ARCHIVE}` });
    } else {
      const shas = Object.fromEntries(Object.entries(from).map(([path, data]) => [path, bytesSha(data)]));
      writeFileSync(at(UPDATE_OLD_SHAS), JSON.stringify(shas));
      script = treeUpdateScript({ fetchNew: `cp ${next} ${UPDATE_NEW_ARCHIVE}` });
    }

    const done = spawnSync('bash', ['-c', script.replaceAll(MACHINE_ROOT, root)], { encoding: 'utf8' });
    expect(done.status).toBe(0);

    const files = Object.fromEntries(
      ['edited.txt', 'clash.txt', 'clash.from-github.txt', 'deleted-clash.txt', 'kept.txt', 'new.txt', 'asset.bin']
        .filter((name) => existsSync(join(app, name)))
        .map((name) => [name, readFileSync(join(app, name)).toString('base64')])
    );
    const removedMissing = !existsSync(join(app, 'deleted.txt'));
    const report = reportOf(done.stdout);

    return {
      files,
      removedMissing,
      oldShasRemoved: !existsSync(at(UPDATE_OLD_SHAS)),
      clashes: report?.clashes.sort((a, b) => a.path.localeCompare(b.path)),
      written: report?.written.sort(),
      removed: report?.removed.sort(),
      installDirs: report?.installDirs.sort()
    };
  };

  it('produces identical files and report for edited, deleted, new and binary files', () => {
    const byArchives = runFixture('archives');
    const byTree = runFixture('tree');

    expect(byTree.files).toEqual(byArchives.files);
    expect(byTree.removedMissing).toBe(true);
    expect(byTree.oldShasRemoved).toBe(true);
    expect(byTree.clashes).toEqual(byArchives.clashes);
    expect(byTree.written).toEqual(byArchives.written);
    expect(byTree.removed).toEqual(byArchives.removed);
    expect(byTree.installDirs).toEqual(byArchives.installDirs);
  });
});
