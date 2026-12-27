import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readLoginPath, runShell } from '../../../desktop/src/main/login-path';
import { NodeTrouble, Trouble, getNode, type Release } from '../../../inspect/src/host/own-node';
import { nodeKeeper } from './own-node';

const release: Release = { version: 'v26.0.0', url: '', sum: '', bytes: 1, macOS: '13.5', darwin: '22.6' };
const HOUR = 3_600_000;

let data: string;
let home: string;
let standIn: string;
let downloads: number;

const fakeNode = (bin: string, says: string) => {
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'node'), `#!/bin/sh\n${says}\n`);
  chmodSync(join(bin, 'node'), 0o755);

  return bin;
};

const own = () => join(data, 'node', release.version, 'bin');

const get: typeof getNode = async ({ decide }) => {
  const theirs = await decide?.();
  if (theirs) {
    return theirs;
  }
  downloads++;

  return fakeNode(own(), 'echo v26.0.0');
};

const keep = async (path: string[], more: Partial<Parameters<typeof nodeKeeper>[0]> = {}) => {
  const env: NodeJS.ProcessEnv = { HOME: home, PATH: [...path, standIn].join(':') };
  await nodeKeeper({ data, standIn, fresh: Promise.resolve(), env, release, get, ...more }).kept;

  return env.PATH?.split(':');
};

beforeEach(() => {
  data = mkdtempSync(join(tmpdir(), 'feega-keeper-'));
  home = join(data, 'person');
  standIn = fakeNode(join(data, 'stand-in'), 'echo 1.3.14');
  downloads = 0;
});

describe('whose Node runs', () => {
  it('leaves a computer with Node alone', async () => {
    const theirs = fakeNode(join(home, 'bin'), 'echo v22.4.0');

    expect(await keep(['/none', theirs])).toEqual(['/none', theirs, standIn]);
    expect(downloads).toBe(0);
    expect(existsSync(own())).toBe(false);
  });

  it('gets one when there is none, before the stand-in', async () => {
    expect(await keep(['/none'])).toEqual(['/none', own(), standIn]);
    expect(downloads).toBe(1);
  });

  it('puts it before a Node that is too old', async () => {
    const old = fakeNode(join(home, 'bin'), 'echo v18.20.0');

    expect(await keep([old])).toEqual([own(), old, standIn]);
  });

  it.each([
    ['nvm', '.nvm/versions/node/v22.9.0/bin'],
    ['fnm', '.local/share/fnm/node-versions/v22.9.0/installation/bin'],
    ['fnm on a Mac', 'Library/Application Support/fnm/node-versions/v22.9.0/installation/bin'],
    ['volta', '.volta/tools/image/node/22.9.0/bin'],
    ['asdf', '.asdf/installs/nodejs/22.9.0/bin'],
    ['mise', '.local/share/mise/installs/node/22.9.0/bin'],
    ['nodenv', '.nodenv/versions/22.9.0/bin']
  ])('finds the Node of %s when the shell does not name it', async (_, bin) => {
    const theirs = fakeNode(join(home, bin), 'echo v22.9.0');

    expect(await keep(['/none'])).toEqual(['/none', theirs, standIn]);
    expect(downloads).toBe(0);
  });

  it('takes the newest one, and none that is too old', async () => {
    fakeNode(join(home, '.nvm/versions/node/v18.20.0/bin'), '');
    expect(await keep([])).toEqual([own(), standIn]);

    fakeNode(join(home, '.nvm/versions/node/v9.0.0/bin'), '');
    fakeNode(join(home, '.nvm/versions/node/v22.9.0/bin'), '');
    const newest = fakeNode(join(home, '.nvm/versions/node/v22.10.0/bin'), '');
    expect(await keep([])).toEqual([newest, standIn]);
  });

  it('keeps a shim that answers only inside a project before the version it found', async () => {
    const shims = fakeNode(join(home, '.asdf/shims'), 'exit 126');
    const theirs = fakeNode(join(home, '.asdf/installs/nodejs/22.9.0/bin'), '');

    expect(await keep([shims])).toEqual([shims, theirs, standIn]);
  });

  it('waits for the shell before it downloads', async () => {
    const theirs = fakeNode(join(home, 'late/bin'), 'echo v22.0.0');
    const env: NodeJS.ProcessEnv = { HOME: home, PATH: standIn };
    const shell = Promise.withResolvers<void>();
    const { settled, kept } = nodeKeeper({ data, standIn, fresh: shell.promise, env, release, get });
    await settled;
    expect(downloads).toBe(0);

    env.PATH = `${theirs}:${env.PATH}`;
    shell.resolve();
    await kept;
    expect(downloads).toBe(0);
    expect(readFileSync(join(data, 'node/theirs'), 'utf8')).toBe(theirs);
  });
});

describe('keeping it', () => {
  it('tries again when the network was away, and not after a wrong sum', async () => {
    let turns = 0;
    const away: typeof getNode = async (wanted) => (++turns < 3 ? Promise.reject(new NodeTrouble(Trouble.Offline, 'away')) : get(wanted));
    await keep([], { get: away, retry: { [Trouble.Offline]: 1, [Trouble.Cut]: HOUR, [Trouble.Damaged]: null, [Trouble.TooOld]: 1 } });
    expect(turns).toBe(3);

    const damaged = vi.fn(async () => Promise.reject(new NodeTrouble(Trouble.Damaged, 'sum')));
    data = mkdtempSync(join(tmpdir(), 'feega-keeper-'));
    await keep([], { get: damaged });
    expect(damaged).toHaveBeenCalledTimes(1);
  });

  it('notices the Node a person installs by hand on a macOS too old for ours', async () => {
    const theirs = join(home, 'bin');
    let turns = 0;
    const tooOld: typeof getNode = async ({ decide }) => {
      if (++turns === 2) {
        fakeNode(theirs, 'echo v22.0.0');
      }
      return (await decide?.()) ?? Promise.reject(new NodeTrouble(Trouble.TooOld, '13.4'));
    };
    await keep([theirs], { get: tooOld, retry: { [Trouble.Offline]: null, [Trouble.Cut]: null, [Trouble.Damaged]: null, [Trouble.TooOld]: 1 } });

    expect(turns).toBe(2);
    expect(readFileSync(join(data, 'node/theirs'), 'utf8')).toBe(theirs);
  });

  it.skipIf(process.platform !== 'darwin')('removes the old version, unless something runs from it', async () => {
    const unusedBin = join(data, 'node/v24.0.0/bin');
    const usedBin = join(data, 'node/v25.0.0/bin');
    fakeNode(unusedBin, '');
    mkdirSync(usedBin, { recursive: true });
    copyFileSync('/bin/sleep', join(usedBin, 'node'));
    execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', join(usedBin, 'node')], { stdio: 'ignore' });
    const running = spawn(join(usedBin, 'node'), ['60']);
    await once(running, 'spawn');
    await keep([]);
    expect(running.exitCode ?? running.signalCode).toBeNull();
    expect([existsSync(unusedBin), existsSync(usedBin)]).toEqual([false, true]);

    running.kill();
    await once(running, 'exit');
    await keep([]);
    expect(existsSync(usedBin)).toBe(false);
  });
});

describe.skipIf(process.platform !== 'darwin')('a real login shell', () => {
  const shellPath = async (rc: string, exists: (path: string) => boolean = () => false) => {
    mkdirSync(home, { recursive: true });
    writeFileSync(join(home, '.zshrc'), rc);
    const env: NodeJS.ProcessEnv = { HOME: home, SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' };
    await readLoginPath({ platform: 'darwin', env, exists, run: (shell, args) => runShell('/usr/bin/env', [`HOME=${home}`, shell, ...args]) });

    return env.PATH?.split(':') ?? [];
  };

  it('finds nvm behind a function that loads it later', async () => {
    const theirs = fakeNode(join(home, '.nvm/versions/node/v22.9.0/bin'), 'echo v22.9.0');

    expect(await shellPath('nvm() { export PATH="$HOME/.nvm/versions/node/v22.9.0/bin:$PATH"; }')).toContain(theirs);
  });

  it('still finds nvm when the shell fails', async () => {
    const theirs = fakeNode(join(home, '.nvm/versions/node/v22.9.0/bin'), 'echo v22.9.0');

    expect(await shellPath('exit 3')).toContain(theirs);
  });

  it.each(['/opt/homebrew/bin', '/usr/local/bin'])('looks in %s when the shell fails', async (bin) => {
    expect(await shellPath('exit 3', (path) => path === bin)).toContain(bin);
  });
});
