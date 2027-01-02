import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { otherProjects } from './other-projects';

let base: string;
let currentDir: string;
let alphaDir: string;
let otherDir: string;
let dupOneDir: string;
let dupTwoDir: string;
let outsideDir: string;

const makeDir = (path: string): string => {
  mkdirSync(path, { recursive: true });

  return path;
};

const write = (root: string, rel: string, content: string | Buffer): void => {
  const full = join(root, rel);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, content);
};

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'other-projects-'));
  currentDir = makeDir(join(base, 'current'));
  alphaDir = makeDir(join(base, 'alpha'));
  otherDir = makeDir(join(base, 'other'));
  dupOneDir = makeDir(join(base, 'work', 'app'));
  dupTwoDir = makeDir(join(base, 'home', 'app'));
  outsideDir = makeDir(join(base, 'outside'));

  write(alphaDir, 'src/index.ts', 'export const hello = "world";\n');
  write(alphaDir, 'node_modules/pkg/index.js', 'module.exports = {};');
  write(alphaDir, '.git/config', '[core]');
  write(alphaDir, 'dist/out.js', 'console.log(1);');
  write(alphaDir, 'build/out.js', 'console.log(1);');
  write(alphaDir, '.next/cache.js', 'x');
  write(alphaDir, '.svelte-kit/generated.js', 'x');
  write(alphaDir, '.hidden/secret.txt', 'hello');
  write(alphaDir, '.env', 'SECRET_TOKEN=xyz');
  write(alphaDir, '.env.local', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'cert.pem', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'private.key', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'store.p12', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'store.pfx', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'id_rsa', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'id_ed25519', 'SECRET_TOKEN=xyz');
  write(alphaDir, '.npmrc', 'SECRET_TOKEN=xyz');
  write(alphaDir, '.netrc', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'credentials.json', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'secrets.yaml', 'SECRET_TOKEN=xyz');
  write(alphaDir, '.ssh/config', 'SECRET_TOKEN=xyz');
  write(alphaDir, '.aws/config', 'SECRET_TOKEN=xyz');
  write(alphaDir, '.feega/chats/chat-1.jsonl', 'SECRET_TOKEN=xyz');
  write(alphaDir, 'bin.dat', Buffer.from([0x00, 0x01, 0x02]));
  write(outsideDir, 'outside.txt', 'SECRET_OUTSIDE');
  symlinkSync(join(outsideDir, 'outside.txt'), join(alphaDir, 'escape.txt'));
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('otherProjects', () => {
  it('lists project names without paths, skips current and missing, and distinguishes duplicates', () => {
    const missing = join(base, 'gone');
    const api = otherProjects({
      recents: () => [currentDir, alphaDir, dupOneDir, dupTwoDir, missing],
      current: () => [currentDir],
      permit: async () => true,
      shared: () => false
    });

    expect(api.list()).toEqual({
      projects: [{ name: 'alpha' }, { name: 'work/app' }, { name: 'home/app' }]
    });
  });

  it('offers the open project too to a chat that belongs to none', () => {
    const api = otherProjects({ recents: () => [currentDir, alphaDir], current: (chat) => (chat === 'free' ? [] : [currentDir]), permit: async () => true, shared: () => false });

    expect(api.list('free')).toEqual({ projects: [{ name: 'current' }, { name: 'alpha' }] });
    expect(api.list('own')).toEqual({ projects: [{ name: 'alpha' }] });
  });

  it('narrows the projects offered to the active selection and keeps the permission question', async () => {
    const permit = vi.fn(async () => true);
    const selected = () => [otherDir];
    const api = otherProjects({ recents: () => [currentDir, alphaDir, otherDir], current: () => [currentDir], permit, shared: () => false, selected });

    expect(api.list()).toEqual({ projects: [{ name: 'other' }] });
    expect(await api.enter('chat-1', 'alpha')).toEqual({ error: 'There are no other projects here.' });
    const entered = await api.enter('chat-1', 'other');
    expect(entered).toMatchObject({ name: 'other' });
    expect('root' in entered).toBe(true);
    expect(permit).toHaveBeenCalledWith('chat-1', 'Look in other?');
  });

  it('hides secret files in list, read, and search', async () => {
    const api = otherProjects({
      recents: () => [alphaDir],
      current: () => [currentDir],
      permit: async () => true,
      shared: () => false
    });

    const listed = await api.look('chat-1', 'ALPHA');
    expect('files' in listed ? listed.files : []).toEqual(['bin.dat', 'src/index.ts']);

    const secrets = [
      '.env',
      '.env.local',
      'cert.pem',
      'private.key',
      'store.p12',
      'store.pfx',
      'id_rsa',
      'id_ed25519',
      '.npmrc',
      '.netrc',
      'credentials.json',
      'secrets.yaml',
      '.ssh/config',
      '.aws/config',
      '.feega/chats/chat-1.jsonl',
      '.git/config'
    ];
    for (const file of secrets) {
      const read = await api.look('chat-1', 'alpha', { path: file });
      expect('error' in read).toBe(true);
    }

    const searched = await api.look('chat-1', 'alpha', { search: 'SECRET_TOKEN' });
    expect('matches' in searched ? searched.matches : null).toEqual([]);
  });

  it('refuses parent traversal, absolute paths, symlinks outside, and binary files', async () => {
    const api = otherProjects({
      recents: () => [alphaDir],
      current: () => [currentDir],
      permit: async () => true,
      shared: () => false
    });

    const traversal = await api.look('chat-1', 'alpha', { path: '../outside/outside.txt' });
    expect('error' in traversal).toBe(true);

    const absolute = await api.look('chat-1', 'alpha', { path: join(outsideDir, 'outside.txt') });
    expect('error' in absolute).toBe(true);

    const link = await api.look('chat-1', 'alpha', { path: 'escape.txt' });
    expect('error' in link).toBe(true);

    const binary = await api.look('chat-1', 'alpha', { path: 'bin.dat' });
    expect('error' in binary).toBe(true);
  });

  it('shares one permission question for two concurrent calls', async () => {
    let finish: (yes: boolean) => void = () => undefined;
    const permit = vi.fn(() => new Promise<boolean>((resolve) => {
      finish = resolve;
    }));
    const api = otherProjects({
      recents: () => [alphaDir],
      current: () => [currentDir],
      permit,
      shared: () => false
    });

    const first = api.enter('chat-1', 'alpha');
    const second = api.enter('chat-1', 'ALPHA');
    expect(permit).toHaveBeenCalledTimes(1);
    expect(permit).toHaveBeenCalledWith('chat-1', 'Look in alpha?');

    finish(true);
    const results = await Promise.all([first, second]);
    expect(results[0]).toEqual(results[1]);
    expect('root' in results[0]).toBe(true);
  });

  it('remembers permission per chat only', async () => {
    const permit = vi.fn(async () => true);
    const api = otherProjects({
      recents: () => [alphaDir, otherDir],
      current: () => [currentDir],
      permit,
      shared: () => false
    });

    await api.enter('chat-1', 'alpha');
    await api.enter('chat-1', 'alpha');
    expect(permit).toHaveBeenCalledTimes(1);

    await api.enter('chat-2', 'alpha');
    expect(permit).toHaveBeenCalledTimes(2);
  });

  it('does not remember a refusal as a yes and tells the agent not to ask again', async () => {
    const permit = vi.fn(async () => false);
    const api = otherProjects({
      recents: () => [alphaDir],
      current: () => [currentDir],
      permit,
      shared: () => false
    });

    const denied = await api.enter('chat-1', 'alpha');
    expect('error' in denied ? denied.error : '').toContain('Do not ask again');

    await api.enter('chat-1', 'alpha');
    expect(permit).toHaveBeenCalledTimes(2);
  });

  it('closes all operations while shared even after earlier permission', async () => {
    let isShared = false;
    const permit = vi.fn(async () => true);
    const api = otherProjects({
      recents: () => [alphaDir],
      current: () => [currentDir],
      permit,
      shared: () => isShared
    });

    const before = await api.enter('chat-1', 'alpha');
    expect('root' in before).toBe(true);

    isShared = true;
    expect(api.list()).toEqual({ error: 'Other projects are closed while this one is shared.' });
    expect(await api.enter('chat-1', 'alpha')).toEqual({ error: 'Other projects are closed while this one is shared.' });
    expect(await api.look('chat-1', 'alpha')).toEqual({ error: 'Other projects are closed while this one is shared.' });
    expect(permit).toHaveBeenCalledTimes(1);
  });
});
