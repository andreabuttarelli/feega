import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { modelOf } from '../../../../src/lib/ai-models';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { fileOpenCodeKeyStore, opencodeKeyPath } from './opencode-key';
import { cleanEnv } from './plan-login';
import { openCodeEnv, ownOpenCodeEnv } from './opencode-config';

const LEASE = { url: 'http://127.0.0.1:4321', secret: 'lease-secret' };
const KEY = 'sk-person-key-123456';
const dirs: string[] = [];

const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'opencode-env-'));
  dirs.push(dir);

  return dir;
};

afterEach(() => {
  vi.unstubAllEnvs();
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('OpenCode own plan and Feega models', () => {
  it('keeps the person key and drops Feega own OpenCode config from a clean environment', () => {
    const dir = tempDir();
    const path = join(dir, 'opencode', 'auth.json');
    mkdirSync(join(dir, 'opencode'), { recursive: true });
    writeFileSync(path, JSON.stringify({ 'opencode-go': { type: 'api', key: KEY } }));
    const feega = openCodeEnv(LEASE, modelOf('openai/gpt-6.2-sol')!);
    const cleaned = cleanEnv({
      PATH: '/usr/bin',
      HOME: '/home/u',
      XDG_DATA_HOME: dir,
      OPENCODE_CONFIG_CONTENT: feega.OPENCODE_CONFIG_CONTENT,
      OPENCODE_DISABLE_PROJECT_CONFIG: '1',
      OPENCODE_DISABLE_AUTOUPDATE: '1',
      OPENCODE_DISABLE_MODELS_FETCH: '1'
    });

    expect(cleaned.OPENCODE_CONFIG_CONTENT).toBeUndefined();
    expect(cleaned.OPENCODE_DISABLE_PROJECT_CONFIG).toBeUndefined();
    expect(cleaned.OPENCODE_DISABLE_AUTOUPDATE).toBeUndefined();
    expect(cleaned.OPENCODE_DISABLE_MODELS_FETCH).toBeUndefined();
    expect(cleaned.XDG_DATA_HOME).toBe(dir);
    expect(opencodeKeyPath(cleaned)).toBe(path);
  });

  it('points Feega models at a separate OpenCode data folder only on Cloud', () => {
    const dir = tempDir();
    vi.stubEnv(HOST_ENV, CLOUD_SANDBOX_HOST);
    const feega = openCodeEnv(LEASE, modelOf('openai/gpt-6.2-sol')!);
    const config = JSON.parse(feega.OPENCODE_CONFIG_CONTENT);

    expect(Object.keys(config.provider)).toEqual(['feega']);
    expect(feega.XDG_DATA_HOME).toBeTruthy();
    expect(feega.XDG_DATA_HOME).not.toBe(dir);
    expect(join(feega.XDG_DATA_HOME, 'opencode', 'auth.json')).not.toBe(join(dir, 'opencode', 'auth.json'));
  });

  it('leaves XDG_DATA_HOME unset on a person computer', () => {
    vi.stubEnv(HOST_ENV, '');
    const feega = openCodeEnv(LEASE, modelOf('openai/gpt-6.2-sol')!);

    expect(feega.XDG_DATA_HOME).toBeUndefined();
  });

  it('starts on the provider connected last, never on a free model nobody chose', () => {
    const dir = tempDir();
    const keys = fileOpenCodeKeyStore(join(dir, 'opencode', 'auth.json'));
    keys.write('anthropic', KEY);
    keys.write('deepseek', KEY);
    keys.write('anthropic', KEY);

    const config = JSON.parse(ownOpenCodeEnv({ XDG_DATA_HOME: dir }).OPENCODE_CONFIG_CONTENT);

    expect(config.model).toBe('anthropic/claude-sonnet-5-5');
    expect(config.disabled_providers).toEqual(['opencode']);
  });

  it('leaves OpenCode alone without a key', () => {
    expect(ownOpenCodeEnv({ XDG_DATA_HOME: tempDir() })).toEqual({});
  });
});
