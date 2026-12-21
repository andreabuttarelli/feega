import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { projectFile, projectFiles } from './file-refs';

let root: string;
let outside: string;

beforeAll(() => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'feega-refs-')));
  root = join(base, 'app');
  outside = join(base, 'secret.txt');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'a.ts'), '');
  writeFileSync(outside, '');
  symlinkSync(outside, join(root, 'src', 'leak.ts'));
  symlinkSync(join(root, 'src', 'a.ts'), join(root, 'src', 'alias.ts'));
});

describe('a file reference from the chat', () => {
  it('resolves a relative file in the project', async () => {
    expect(await projectFile(root, 'src/a.ts')).toBe('src/a.ts');
  });

  it('resolves an absolute path inside the project to a relative one', async () => {
    expect(await projectFile(root, join(root, 'src', 'a.ts'))).toBe('src/a.ts');
  });

  it('refuses a file that does not exist', async () => {
    expect(await projectFile(root, 'src/none.ts')).toBeNull();
  });

  it('refuses a directory', async () => {
    expect(await projectFile(root, 'src')).toBeNull();
  });

  it('refuses an absolute path outside the project', async () => {
    expect(await projectFile(root, outside)).toBeNull();
  });

  it('refuses parent segments even when they land inside', async () => {
    expect(await projectFile(root, 'src/../src/a.ts')).toBeNull();
    expect(await projectFile(root, '../secret.txt')).toBeNull();
  });

  it('refuses a symlink that leaves the project', async () => {
    expect(await projectFile(root, 'src/leak.ts')).toBeNull();
  });

  it('keeps a symlink that stays in the project', async () => {
    expect(await projectFile(root, 'src/alias.ts')).toBe('src/alias.ts');
  });

  it('answers many paths at once', async () => {
    expect(await projectFiles(root, ['src/a.ts', 'nope.ts'])).toEqual({ 'src/a.ts': 'src/a.ts', 'nope.ts': null });
  });
});
