import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { contained, realInside } from './contained-files';

function project() {
  const base = mkdtempSync(join(tmpdir(), 'contained-'));
  const root = join(base, 'app');
  const outside = join(base, 'outside');
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(root, 'src', 'a.txt'), 'a');
  writeFileSync(join(outside, 'secret.txt'), 'secret');
  symlinkSync(join(outside, 'secret.txt'), join(root, 'link.txt'));
  symlinkSync(outside, join(root, 'linked-dir'));
  writeFileSync(join(root, '.env'), 'KEY=1');
  writeFileSync(join(root, 'package.json'), '{}');
  symlinkSync(join(root, '.env'), join(root, 'notes.txt'));
  symlinkSync(join(root, 'package.json'), join(root, 'readme.txt'));

  return root;
}

describe('realInside', () => {
  it('accepts a file inside the project and one not created yet', async () => {
    const root = project();

    expect(await realInside(root, 'src/a.txt')).toBe(true);
    expect(await realInside(root, 'src/new/deep.txt')).toBe(true);
  });

  it('refuses a symlink that points outside the project', async () => {
    expect(await realInside(project(), 'link.txt')).toBe(false);
  });

  it('refuses a path under a symlinked folder that points outside', async () => {
    expect(await realInside(project(), 'linked-dir/new.txt')).toBe(false);
  });
});

describe('contained', () => {
  it('does not read a file that escapes the project', async () => {
    const read = vi.fn(async () => 'secret');

    expect(await contained(project(), { read, write: async () => undefined }).read('link.txt')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('does not write a file that escapes the project', async () => {
    const write = vi.fn(async () => undefined);

    await expect(contained(project(), { read: async () => null, write }).write('link.txt', 'x')).rejects.toThrow('outside the project');
    expect(write).not.toHaveBeenCalled();
  });

  it('passes a file inside the project through', async () => {
    const write = vi.fn(async () => undefined);
    const files = contained(project(), { read: async () => 'a', write });

    expect(await files.read('src/a.txt')).toBe('a');
    await files.write('src/a.txt', 'b');
    expect(write).toHaveBeenCalledWith('src/a.txt', 'b');
  });

  it('does not read a secret reached through a symlink', async () => {
    const read = vi.fn(async () => 'KEY=1');

    expect(await contained(project(), { read, write: async () => undefined }).read('notes.txt')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('does not write a secret reached through a symlink', async () => {
    const write = vi.fn(async () => undefined);

    await expect(contained(project(), { read: async () => null, write }).write('notes.txt', 'x')).rejects.toThrow('Feega does not write');
    expect(write).not.toHaveBeenCalled();
  });

  it('does not write package.json reached through a symlink, but reads it', async () => {
    const write = vi.fn(async () => undefined);
    const files = contained(project(), { read: async () => '{}', write });

    await expect(files.write('readme.txt', 'x')).rejects.toThrow('Feega does not write');
    expect(await files.read('readme.txt')).toBe('{}');
    expect(write).not.toHaveBeenCalled();
  });
});
