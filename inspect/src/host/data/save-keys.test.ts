import { execFile } from 'node:child_process';
import { mkdtemp, readFile, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { NAMES_ENV } from '../redact';
import { parseEnv } from './env-text';
import { saveKeys } from './save-keys';

const execFileAsync = promisify(execFile);

async function makeTempDir(prefix: string): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix));
}

async function initRepo(root: string): Promise<void> {
  await execFileAsync('git', ['init'], { cwd: root });
  await execFileAsync('git', ['config', 'user.email', 'test@example.com'], { cwd: root });
  await execFileAsync('git', ['config', 'user.name', 'Test'], { cwd: root });
}

describe('saveKeys', () => {
  it('writes .env with mode 0600, adds it to info/exclude and leaves .gitignore untouched', async () => {
    const root = await makeTempDir('save-keys-git-');
    await initRepo(root);
    await writeFile(join(root, '.gitignore'), 'node_modules\n', 'utf8');

    const result = await saveKeys({ root, vars: [{ key: 'API_KEY', value: 'secret # 1' }], host: {} });

    expect(result).toEqual({ saved: true });
    expect(parseEnv(await readFile(join(root, '.env'), 'utf8'))).toEqual({ API_KEY: 'secret # 1' });
    expect((await stat(join(root, '.env'))).mode & 0o777).toBe(0o600);
    expect(await readFile(join(root, '.gitignore'), 'utf8')).toBe('node_modules\n');
    expect(await readFile(join(root, '.git/info/exclude'), 'utf8')).toContain('.env');
  });

  it('prefers .env.local when present and keeps unrelated lines unchanged', async () => {
    const root = await makeTempDir('save-keys-local-');
    await writeFile(join(root, '.env.local'), '# top\nKEEP=yes\nOLD=1\n', 'utf8');

    const result = await saveKeys({ root, vars: [{ key: 'OLD', value: '2' }], host: {} });

    expect(result).toEqual({ saved: true });
    expect(await readFile(join(root, '.env.local'), 'utf8')).toBe('# top\nKEEP=yes\nOLD=2\n');
  });

  it('refuses to write when the env file is tracked by git', async () => {
    const root = await makeTempDir('save-keys-tracked-');
    await initRepo(root);
    await writeFile(join(root, '.env'), 'A=1\n', 'utf8');
    await execFileAsync('git', ['add', '.env'], { cwd: root });

    const result = await saveKeys({ root, vars: [{ key: 'A', value: 'super-secret' }], host: {} });

    expect(result.saved).toBe(false);
    if (!result.saved) {
      expect(result.reason).toContain('tracked');
      expect(result.reason).not.toContain('super-secret');
    }
    expect(await readFile(join(root, '.env'), 'utf8')).toBe('A=1\n');
  });

  it('refuses a symlink pointing outside the project root', async () => {
    const root = await makeTempDir('save-keys-sym-');
    const outside = await makeTempDir('save-keys-out-');
    const outsideFile = join(outside, 'secret.env');
    await writeFile(outsideFile, 'X=1\n', 'utf8');
    await symlink(outsideFile, join(root, '.env.local'));

    const result = await saveKeys({ root, vars: [{ key: 'X', value: '2' }], host: {} });

    expect(result.saved).toBe(false);
    expect(await readFile(outsideFile, 'utf8')).toBe('X=1\n');
  });

  it('refuses invalid names, reserved names, null bytes and oversized values without leaking values', async () => {
    const root = await makeTempDir('save-keys-bad-');
    const cases = [
      [{ key: 'lower', value: 'secret-a' }],
      [{ key: 'FEEGA_TOKEN', value: 'secret-b' }],
      [{ key: 'PATH', value: 'secret-c' }],
      [{ key: 'GOOD', value: 'bad\0secret' }],
      [{ key: 'GOOD', value: 'x'.repeat(8193) }]
    ];

    for (const vars of cases) {
      const result = await saveKeys({ root, vars, host: {} });
      expect(result.saved).toBe(false);
      if (!result.saved) {
        expect(result.reason).not.toContain(vars[0].value);
      }
    }
  });

  it('writes no file and sets nothing in Cloud when the API fails', async () => {
    const root = await makeTempDir('save-keys-cloud-fail-');
    const host: Record<string, string | undefined> = { [HOST_ENV]: CLOUD_SANDBOX_HOST, [NAMES_ENV]: 'OLD' };

    const result = await saveKeys({
      root,
      vars: [{ key: 'NEW_KEY', value: 'val-123' }],
      host,
      saveCloud: async () => {
        throw new Error('api refused val-123');
      }
    });

    expect(result.saved).toBe(false);
    if (!result.saved) {
      expect(result.reason).not.toContain('val-123');
    }
    expect(host.NEW_KEY).toBeUndefined();
    expect(host[NAMES_ENV]).toBe('OLD');
    await expect(readFile(join(root, '.env'), 'utf8')).rejects.toThrow();
  });

  it('sets env values and NAMES_ENV in Cloud when the API succeeds', async () => {
    const root = await makeTempDir('save-keys-cloud-ok-');
    const host: Record<string, string | undefined> = { [HOST_ENV]: CLOUD_SANDBOX_HOST, [NAMES_ENV]: 'OLD' };
    let sent = false;

    const result = await saveKeys({
      root,
      vars: [{ key: 'NEW_KEY', value: 'val-456' }],
      host,
      saveCloud: async () => {
        sent = true;
      }
    });

    expect(result).toEqual({ saved: true });
    expect(sent).toBe(true);
    expect(host.NEW_KEY).toBe('val-456');
    expect(host[NAMES_ENV]).toBe('OLD,NEW_KEY');
    await expect(readFile(join(root, '.env'), 'utf8')).rejects.toThrow();
  });
});
