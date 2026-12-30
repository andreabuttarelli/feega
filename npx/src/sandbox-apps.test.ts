import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { arrivedApp, rememberApp } from './sandbox-apps';

const dirs: string[] = [];

const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-app-file-'));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  while (dirs.length) {
    rmSync(dirs.pop()!, { recursive: true, force: true });
  }
});

describe('rememberApp', () => {
  it('writes the picked app folder to FEEGA_CHOICE_FILE for the next wake', () => {
    const file = join(tempDir(), '.feega-app');

    rememberApp({ FEEGA_CHOICE_FILE: file }, 'apps/web');

    expect(readFileSync(file, 'utf8')).toBe('apps/web\n');
  });

  it('clears FEEGA_CHOICE_FILE when the root app is picked', () => {
    const file = join(tempDir(), '.feega-app');

    rememberApp({ FEEGA_CHOICE_FILE: file }, 'apps/web');
    rememberApp({ FEEGA_CHOICE_FILE: file }, '');

    expect(readFileSync(file, 'utf8')).toBe('');
  });

  it('does nothing when FEEGA_CHOICE_FILE is not set', () => {
    expect(() => rememberApp({}, 'apps/web')).not.toThrow();
  });
});

describe('arrivedApp', () => {
  it('reads the choice and the hint only once the files are there', () => {
    const root = tempDir();
    const env = { FEEGA_CHOICE_FILE: join(root, '.feega-app'), FEEGA_APP_HINT: 'apps/web' };

    expect(arrivedApp(env, root)).toBeNull();
    mkdirSync(join(root, 'apps/web'), { recursive: true });
    writeFileSync(join(root, 'apps/web/package.json'), '{}');
    expect(arrivedApp(env, root)).toBe('apps/web');
    writeFileSync(env.FEEGA_CHOICE_FILE, 'apps/admin\n');
    expect(arrivedApp(env, root)).toBe('apps/admin');
    expect(arrivedApp({ ...env, FEEGA_APP: 'apps/shop' }, root)).toBe('apps/shop');
  });
});
