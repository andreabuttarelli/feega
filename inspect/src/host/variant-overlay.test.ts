import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVariant, removeOverride, writeOverride } from '../../../packages/source-map/src/variants-store';
import { overlayDir, removeOverlay, syncOverlay } from './variant-overlay';

function put(root: string, file: string, text: string) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'variant-overlay-'));
  put(root, 'package.json', '{"name":"x"}');
  put(root, 'tsconfig.json', '{}');
  put(root, 'app/layout.tsx', 'layout');
  put(root, 'app/page.tsx', '<h1>Base</h1>');
  put(root, 'public/logo.svg', '<svg/>');
  put(root, 'node_modules/next/index.js', 'next');
  put(root, '.next/cache/x', 'cache');
  put(root, '.git/HEAD', 'ref');
  put(root, '.feega/variants/old/manifest.json', '{}');

  return root;
}

const read = (root: string, id: string, file: string) => readFileSync(join(overlayDir(root, id), file), 'utf8');

describe('variant overlay', () => {
  it('mirrors the project without dependencies, build output and feega folders', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });

    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'app/layout.tsx')).toBe('layout');
    expect(read(root, made.id, 'public/logo.svg')).toBe('<svg/>');
    for (const skipped of ['node_modules', '.next', '.git', '.feega']) {
      expect(existsSync(join(overlayDir(root, made.id), skipped))).toBe(false);
    }
  });

  it('serves the override and leaves the real file alone', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });
    await syncOverlay(root, made.id);

    await writeOverride(root, made.id, 'app/page.tsx', '<h1>Variant</h1>');
    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'app/page.tsx')).toBe('<h1>Variant</h1>');
    expect(readFileSync(join(root, 'app/page.tsx'), 'utf8')).toBe('<h1>Base</h1>');
  });

  it('keeps the real file intact when an override is written over a linked file twice', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });
    await writeOverride(root, made.id, 'app/page.tsx', 'one');
    await syncOverlay(root, made.id);
    await writeOverride(root, made.id, 'app/page.tsx', 'two');
    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'app/page.tsx')).toBe('two');
    expect(readFileSync(join(root, 'app/page.tsx'), 'utf8')).toBe('<h1>Base</h1>');
  });

  it('shows edits made to the real project in the overlay', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });
    await syncOverlay(root, made.id);

    writeFileSync(join(root, 'app/layout.tsx'), 'changed');
    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'app/layout.tsx')).toBe('changed');
  });

  it('links big files and copies the config files next may rewrite', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });

    await syncOverlay(root, made.id);

    expect(statSync(join(overlayDir(root, made.id), 'public/logo.svg')).ino).toBe(statSync(join(root, 'public/logo.svg')).ino);
    expect(statSync(join(overlayDir(root, made.id), 'tsconfig.json')).ino).not.toBe(statSync(join(root, 'tsconfig.json')).ino);
  });

  it('gives the real file back when the override is removed', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });
    await writeOverride(root, made.id, 'app/page.tsx', 'one');
    await syncOverlay(root, made.id);

    await removeOverride(root, made.id, 'app/page.tsx');
    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'app/page.tsx')).toBe('<h1>Base</h1>');
  });

  it('creates files that only the variant has and drops files the project lost', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });
    await syncOverlay(root, made.id);

    await writeOverride(root, made.id, 'app/Hero.tsx', 'hero');
    const { rm } = await import('node:fs/promises');
    await rm(join(root, 'app/layout.tsx'));
    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'app/Hero.tsx')).toBe('hero');
    expect(existsSync(join(overlayDir(root, made.id), 'app/layout.tsx'))).toBe(false);
  });

  it('removes the whole overlay', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });
    await syncOverlay(root, made.id);

    await removeOverlay(root, made.id);

    expect(existsSync(overlayDir(root, made.id))).toBe(false);
  });

  it.each(['', '.', '..', '../..', 'a/b', '../../src'])('never removes outside its own folder for the id "%s"', async (id) => {
    const root = project();
    put(root, 'src/keep.ts', 'keep');

    await removeOverlay(root, id).catch(() => undefined);

    expect(existsSync(join(root, 'src/keep.ts'))).toBe(true);
    expect(existsSync(join(root, 'app/page.tsx'))).toBe(true);
    expect(existsSync(join(root, '.feega/variants/old/manifest.json'))).toBe(true);
  });

  it('keeps node_modules, .next and .gitignore in the overlay without descending into them', async () => {
    const root = project();
    const made = await createVariant(root, { name: 'A', routes: ['/'] });
    const dir = overlayDir(root, made.id);
    await syncOverlay(root, made.id);

    put(dir, 'node_modules/pkg/index.js', 'dep');
    put(dir, '.next/static/chunk.js', 'chunk');
    put(dir, '.gitignore', '*\n');
    put(dir, 'stale/old.ts', 'old');

    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'node_modules/pkg/index.js')).toBe('dep');
    expect(read(root, made.id, '.next/static/chunk.js')).toBe('chunk');
    expect(read(root, made.id, '.gitignore')).toBe('*\n');
    expect(existsSync(join(dir, 'stale/old.ts'))).toBe(false);
  });

  it('syncs many files across shared subdirectories under bounded concurrency', async () => {
    const root = project();
    const total = 80;
    for (let i = 0; i < total; i += 1) {
      put(root, `src/group-${i % 4}/file-${i}.ts`, `export const n = ${i};\n`);
    }
    const made = await createVariant(root, { name: 'Bulk', routes: ['/'] });

    await syncOverlay(root, made.id);

    expect(read(root, made.id, 'src/group-0/file-0.ts')).toBe('export const n = 0;\n');
    expect(read(root, made.id, 'src/group-3/file-79.ts')).toBe('export const n = 79;\n');
  });
});
