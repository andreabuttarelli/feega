import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runnerOf } from '../git-runner';
import { Reason, makeCheckpoint } from './snapshot';

const git = runnerOf('git');
const WORDS = { title: 'T', line: 'L', reason: Reason.ByHand };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'protocol.file.allow=always', ...args], { cwd, encoding: 'utf8' });

const fingerprint = (cwd: string) =>
  [
    ['rev-parse', 'HEAD'],
    ['symbolic-ref', 'HEAD'],
    ['ls-files', '-s', '--stage'],
    ['status', '--porcelain=v2'],
    ['stash', 'list'],
    ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/tags', 'refs/remotes', 'refs/stash'],
    ['config', '--local', '--list']
  ]
    .map((args) => { try { return sh(cwd, ...args); } catch { return 'none'; } })
    .join('|');

let dir: string;
let marker: string;

const hook = (name: string) => {
  const file = join(dir, '.git', 'hooks', name);
  writeFileSync(file, `#!/bin/sh\necho ${name} >> "${marker}"\n`);
  chmodSync(file, 0o755);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cks-'));
  marker = join(dir, '..', `${dir.split('/').pop()}-hooks.log`);
  sh(dir, 'init', '-q', '-b', 'main');
  sh(dir, 'config', 'user.email', 'a@b.c');
  sh(dir, 'config', 'user.name', 'A');
  writeFileSync(join(dir, 'a.txt'), 'one\n');
  writeFileSync(join(dir, 'b.txt'), 'b\n');
  sh(dir, 'add', '.');
  sh(dir, 'commit', '-q', '-m', 'init');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(marker, { force: true });
});

const files = (tree: string) => sh(dir, 'ls-tree', '-r', '--name-only', tree).split('\n');

describe('git state intacto', () => {
  it('con un file in stage e uno mezzo in stage', async () => {
    writeFileSync(join(dir, 'a.txt'), 'two\n');
    sh(dir, 'add', 'a.txt');
    writeFileSync(join(dir, 'b.txt'), 'b1\n');
    sh(dir, 'add', 'b.txt');
    writeFileSync(join(dir, 'b.txt'), 'b2\n');
    const before = fingerprint(dir);
    expect((await makeCheckpoint(git, dir, WORDS))?.created).toBe(true);
    expect(fingerprint(dir)).toBe(before);
    expect(sh(dir, 'show', ':b.txt')).toBe('b1\n');
  });

  it('durante un merge in conflitto', async () => {
    sh(dir, 'checkout', '-q', '-b', 'other');
    writeFileSync(join(dir, 'a.txt'), 'other\n');
    sh(dir, 'commit', '-qam', 'o');
    sh(dir, 'checkout', '-q', 'main');
    writeFileSync(join(dir, 'a.txt'), 'main\n');
    sh(dir, 'commit', '-qam', 'm');
    try { sh(dir, 'merge', 'other'); } catch { /* conflict expected */ }
    const before = fingerprint(dir);
    expect((await makeCheckpoint(git, dir, WORDS))?.created).toBe(true);
    expect(fingerprint(dir)).toBe(before);
    expect(existsSync(join(dir, '.git', 'MERGE_HEAD'))).toBe(true);
  });

  it('in un worktree collegato', async () => {
    const other = `${dir}-wt`;
    sh(dir, 'worktree', 'add', '-q', other, '-b', 'wt');
    writeFileSync(join(other, 'w.txt'), 'w');
    const before = fingerprint(other);
    const made = await makeCheckpoint(git, other, WORDS);
    expect(made?.created).toBe(true);
    expect(fingerprint(other)).toBe(before);
    expect(files(made!.checkpoint.tree)).toContain('w.txt');
    rmSync(other, { recursive: true, force: true });
  });

  it('con un submodule: il link resta fuori, nessun errore', async () => {
    const sub = mkdtempSync(join(tmpdir(), 'cks-sub-'));
    sh(sub, 'init', '-q', '-b', 'main');
    sh(sub, 'config', 'user.email', 'a@b.c');
    sh(sub, 'config', 'user.name', 'A');
    writeFileSync(join(sub, 's.txt'), 's');
    sh(sub, 'add', '.');
    sh(sub, 'commit', '-q', '-m', 's');
    sh(dir, 'submodule', 'add', '-q', sub, 'vendor');
    sh(dir, 'commit', '-q', '-m', 'sub');
    writeFileSync(join(dir, 'a.txt'), 'two\n');
    const before = fingerprint(dir);
    const made = await makeCheckpoint(git, dir, WORDS);
    expect(made?.created).toBe(true);
    expect(fingerprint(dir)).toBe(before);
    expect(files(made!.checkpoint.tree)).not.toContain('vendor');
    rmSync(sub, { recursive: true, force: true });
  });

  it('una cartella con un altro repo dentro resta fuori, il resto si salva', async () => {
    const nested = join(dir, 'nested');
    sh(dir, 'init', '-q', nested);
    writeFileSync(join(nested, 'n.txt'), 'n');
    writeFileSync(join(dir, 'a.txt'), 'two\n');
    const made = await makeCheckpoint(git, dir, WORDS);
    expect(made?.created).toBe(true);
    expect(files(made!.checkpoint.tree)).toContain('a.txt');
    expect(files(made!.checkpoint.tree)).not.toContain('nested');
  });

  it('un file diventato cartella si salva', async () => {
    await makeCheckpoint(git, dir, WORDS);
    rmSync(join(dir, 'a.txt'));
    mkdirSync(join(dir, 'a.txt'));
    writeFileSync(join(dir, 'a.txt', 'b.txt'), 'b');
    const made = await makeCheckpoint(git, dir, WORDS);
    expect(files(made!.checkpoint.tree)).toContain('a.txt/b.txt');
  });

  it('con autocrlf e un filtro lfs: i byte restano, nessun filtro parte', async () => {
    sh(dir, 'config', 'core.autocrlf', 'true');
    const ran = join(dir, '..', `${dir.split('/').pop()}-filter.log`);
    sh(dir, 'config', 'filter.lfs.clean', `sh -c 'echo clean >> ${ran}; cat'`);
    sh(dir, 'config', 'filter.lfs.smudge', 'cat');
    writeFileSync(join(dir, '.gitattributes'), '*.bin filter=lfs\n');
    writeFileSync(join(dir, 'big.bin'), 'x\r\ny\r\n');
    const made = await makeCheckpoint(git, dir, WORDS);
    expect(existsSync(ran)).toBe(false);
    expect(sh(dir, 'cat-file', 'blob', `${made!.checkpoint.tree}:big.bin`)).toBe('x\r\ny\r\n');
  });

  it('nessun hook parte', async () => {
    for (const name of ['pre-commit', 'post-commit', 'reference-transaction', 'post-index-change', 'pre-auto-gc']) {
      hook(name);
    }
    writeFileSync(join(dir, 'a.txt'), 'two\n');
    await makeCheckpoint(git, dir, WORDS);
    expect(existsSync(marker)).toBe(false);
  });
});

describe('segreti e ignorati', () => {
  beforeEach(() => {
    writeFileSync(join(dir, '.gitignore'), 'ignored.txt\ntracked-ignored.txt\n');
  });

  it('un file tracciato ma ignorato entra, uno ignorato non tracciato mai', async () => {
    writeFileSync(join(dir, 'tracked-ignored.txt'), 't');
    sh(dir, 'add', '-f', 'tracked-ignored.txt');
    sh(dir, 'commit', '-q', '-m', 't');
    writeFileSync(join(dir, 'tracked-ignored.txt'), 't2');
    writeFileSync(join(dir, 'ignored.txt'), 'i');
    const list = files((await makeCheckpoint(git, dir, WORDS))!.checkpoint.tree);
    expect(list).toContain('tracked-ignored.txt');
    expect(list).not.toContain('ignored.txt');
  });

  it('un .env tracciato non entra, nemmeno nelle sottocartelle, né pem e id_rsa', async () => {
    mkdirSync(join(dir, 'apps', 'web'), { recursive: true });
    mkdirSync(join(dir, 'keys'));
    const secrets = ['.env', 'apps/web/.env.local', 'keys/server.pem', 'keys/id_rsa', 'keys/tls.key'];
    for (const path of secrets) {
      writeFileSync(join(dir, path), 'secret');
    }
    sh(dir, 'add', '-f', ...secrets);
    sh(dir, 'commit', '-q', '-m', 'oops');
    writeFileSync(join(dir, '.env'), 'secret2');
    writeFileSync(join(dir, 'apps', 'web', '.env.example'), 'ok');
    const list = files((await makeCheckpoint(git, dir, WORDS))!.checkpoint.tree);
    for (const path of secrets) {
      expect(list).not.toContain(path);
    }
    expect(list).toContain('apps/web/.env.example');
    expect(readFileSync(join(dir, '.env'), 'utf8')).toBe('secret2');
  });
});

describe('private index e concorrenza', () => {
  it('prende un file cambiato nello stesso secondo, anche a parità di dimensione', async () => {
    writeFileSync(join(dir, 'a.txt'), 'aaa\n');
    await makeCheckpoint(git, dir, WORDS);
    for (const letter of ['b', 'c', 'd', 'e', 'f']) {
      writeFileSync(join(dir, 'a.txt'), `${letter.repeat(3)}\n`);
      const made = await makeCheckpoint(git, dir, WORDS);
      expect(made?.created).toBe(true);
      expect(sh(dir, 'show', `${made!.checkpoint.tree}:a.txt`)).toBe(`${letter.repeat(3)}\n`);
    }
  });

  it('toglie dal checkpoint un file cancellato o diventato segreto', async () => {
    writeFileSync(join(dir, 'gone.txt'), 'g');
    await makeCheckpoint(git, dir, WORDS);
    rmSync(join(dir, 'gone.txt'));
    const made = await makeCheckpoint(git, dir, WORDS);
    expect(files(made!.checkpoint.tree)).not.toContain('gone.txt');
  });

  it('più checkpoint insieme: nessun ref rotto, nessun index.lock nel repo', async () => {
    writeFileSync(join(dir, 'a.txt'), 'two\n');
    const made = await Promise.all([1, 2, 3, 4].map(() => makeCheckpoint(git, dir, WORDS)));
    expect(made.every((one) => one !== null)).toBe(true);
    const refs = sh(dir, 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/feega/checkpoints').split('\n').filter(Boolean);
    expect(refs.length).toBeGreaterThanOrEqual(1);
    for (const row of refs) {
      sh(dir, 'cat-file', '-e', row.split(' ')[1]);
    }
    expect(existsSync(join(dir, '.git', 'index.lock'))).toBe(false);
    expect(sh(dir, 'fsck', '--no-dangling', '--no-progress')).not.toMatch(/error|broken/i);
  });

  it('un altro processo che tiene il lock del private index: aspetta e riesce', async () => {
    const real = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: dir, encoding: 'utf8' }).trim();
    const lock = `${join(tmpdir(), 'feega-checkpoint-index', `${createHash('sha1').update(real).digest('hex')}.index`)}.lock`;
    mkdirSync(join(tmpdir(), 'feega-checkpoint-index'), { recursive: true });
    writeFileSync(lock, '');
    setTimeout(() => rmSync(lock, { force: true }), 300);
    writeFileSync(join(dir, 'a.txt'), 'locked\n');
    const made = await makeCheckpoint(git, dir, WORDS);
    expect(made?.created).toBe(true);
    expect(existsSync(join(dir, '.git', 'index.lock'))).toBe(false);
  });
});
