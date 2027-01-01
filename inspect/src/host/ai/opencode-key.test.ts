import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { envOpenCodeKeyStore, fileOpenCodeKeyStore, opencodeKeyPath } from './opencode-key';

const dirs: string[] = [];
const KEY = 'sk-test-key-123456';
const OTHER = { type: 'api', key: 'keep-me' };

const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'opencode-key-'));
  dirs.push(dir);

  return dir;
};

const authOf = (dir: string): string => join(dir, 'opencode', 'auth.json');

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('OpenCode key store', () => {
  it('reads missing as empty and writes keys with safe permissions', () => {
    const dir = tempDir();
    const path = authOf(dir);
    const store = fileOpenCodeKeyStore(path);

    expect(store.connected()).toEqual([]);
    expect(store.write('opencode-go', KEY)).toBe(true);
    expect(store.connected()).toEqual(['opencode-go']);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ 'opencode-go': { type: 'api', key: KEY } });
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  it('tracks several known providers and keeps unknown entries', () => {
    const dir = tempDir();
    const path = authOf(dir);
    mkdirSync(join(dir, 'opencode'), { recursive: true });
    writeFileSync(path, JSON.stringify({ other: OTHER }));
    const store = fileOpenCodeKeyStore(path);

    expect(store.write('opencode-go', KEY)).toBe(true);
    expect(store.write('anthropic', 'sk-ant-123456')).toBe(true);
    expect(store.write('openai', 'sk-oai-123456')).toBe(true);
    expect(store.connected()).toEqual(['opencode-go', 'anthropic', 'openai']);
    expect(JSON.parse(readFileSync(path, 'utf8')).other).toEqual(OTHER);

    expect(store.clear('anthropic')).toBe(true);
    expect(store.connected()).toEqual(['opencode-go', 'openai']);
    expect(JSON.parse(readFileSync(path, 'utf8')).other).toEqual(OTHER);

    expect(store.clear()).toBe(true);
    expect(store.connected()).toEqual([]);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ other: OTHER });
  });

  it('refuses unknown providers on write and clear', () => {
    const dir = tempDir();
    const path = authOf(dir);
    const store = fileOpenCodeKeyStore(path);

    expect(store.write('not-a-provider', KEY)).toBe(false);
    expect(store.clear('not-a-provider')).toBe(false);
    expect(store.connected()).toEqual([]);
  });

  it('ignores invalid api entries when listing connected providers', () => {
    const dir = tempDir();
    const path = authOf(dir);
    mkdirSync(join(dir, 'opencode'), { recursive: true });
    writeFileSync(path, JSON.stringify({
      openai: { type: 'api', key: '' },
      anthropic: { type: 'oauth', key: KEY },
      groq: { type: 'api', key: KEY }
    }));
    const store = fileOpenCodeKeyStore(path);

    expect(store.connected()).toEqual(['groq']);
  });

  it('refuses to write or clear through an unparseable file', () => {
    const dir = tempDir();
    const path = authOf(dir);
    mkdirSync(join(dir, 'opencode'), { recursive: true });
    writeFileSync(path, 'not json {');
    const store = fileOpenCodeKeyStore(path);

    expect(store.connected()).toEqual([]);
    expect(store.write('opencode-go', KEY)).toBe(false);
    expect(store.clear()).toBe(false);
    expect(readFileSync(path, 'utf8')).toBe('not json {');
  });

  it('takes the folder from XDG_DATA_HOME or HOME and creates it', () => {
    const dir = tempDir();
    const store = envOpenCodeKeyStore({ XDG_DATA_HOME: dir });

    expect(store).not.toBeNull();
    expect(store!.connected()).toEqual([]);
    expect(store!.write('opencode-go', KEY)).toBe(true);
    expect(JSON.parse(readFileSync(authOf(dir), 'utf8'))['opencode-go'].key).toBe(KEY);
    expect(opencodeKeyPath({ XDG_DATA_HOME: dir })).toBe(authOf(dir));
    expect(opencodeKeyPath({ HOME: dir })).toBe(join(dir, '.local', 'share', 'opencode', 'auth.json'));
    expect(envOpenCodeKeyStore({ PATH: '/usr/bin' })).toBeNull();
  });
});
