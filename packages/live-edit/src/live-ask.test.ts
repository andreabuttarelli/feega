import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { containedFull, reader } from './live-ask';

function project() {
  const base = mkdtempSync(join(tmpdir(), 'live-ask-'));
  const root = join(base, 'app');
  const outside = join(base, 'outside');
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(root, 'src/Page.svelte'), '<p>page</p>');
  writeFileSync(join(root, '.env'), 'SECRET=1');
  writeFileSync(join(outside, 'private.txt'), 'private');

  return { root, outside };
}

describe('reader', () => {
  it('reads a file of the project and answers null for a missing one', async () => {
    const { root } = project();

    expect(await reader(root)('src/Page.svelte')).toBe('<p>page</p>');
    expect(await reader(root)('src/Missing.svelte')).toBeNull();
  });

  it('refuses a path that leaves the project lexically', async () => {
    const { root } = project();

    expect(await reader(root)('../outside/private.txt')).toBeNull();
  });

  it('refuses a symlink that leaves the project, to a file or to a folder', async () => {
    const { root, outside } = project();
    symlinkSync(join(outside, 'private.txt'), join(root, 'src/link.txt'));
    symlinkSync(outside, join(root, 'src/linked'));

    expect(await reader(root)('src/link.txt')).toBeNull();
    expect(await reader(root)('src/linked/private.txt')).toBeNull();
  });

  it('refuses a secret, also behind a symlink inside the project', async () => {
    const { root } = project();
    symlinkSync(join(root, '.env'), join(root, 'src/config.txt'));

    expect(await reader(root)('.env')).toBeNull();
    expect(await reader(root)('src/config.txt')).toBeNull();
  });
});

describe('containedFull', () => {
  it('names the file of a new path inside the project, and refuses one under an outside symlink', async () => {
    const { root, outside } = project();
    symlinkSync(outside, join(root, 'src/linked'));

    expect(await containedFull(root, 'src/New.svelte')).toBe(join(root, 'src/New.svelte'));
    expect(await containedFull(root, 'src/linked/New.svelte')).toBeNull();
  });
});
