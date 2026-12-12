import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlan, createVariant, discardVariant, listVariants, overrideOf, overridesOf, VariantError, writeOverride } from './variants-store.ts';

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'variants-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

describe('design variants store', () => {
  it('creates an empty variant with a manifest and a gitignore for the folder', async () => {
    const root = project({});
    const made = await createVariant(root, { name: 'Bold hero', routes: ['/'] });

    expect(made).toMatchObject({ name: 'Bold hero', routes: ['/'], base: {} });
    expect(made.id).toBe('bold-hero');
    expect(await listVariants(root)).toEqual([made]);
    expect(readFileSync(join(root, '.feega/variants/.gitignore'), 'utf8')).toBe('*\n');
  });

  it('gives a second variant with the same name its own id', async () => {
    const root = project({});
    const first = await createVariant(root, { name: 'Hero', routes: ['/'] });
    const second = await createVariant(root, { name: 'Hero', routes: ['/'] });

    expect(second.id).not.toBe(first.id);
  });

  it('keeps an override out of the real file and records the base hash once', async () => {
    const root = project({ 'src/Hero.svelte': '<h1>Hi</h1>' });
    const made = await createVariant(root, { name: 'a', routes: ['/'] });
    await writeOverride(root, made.id, 'src/Hero.svelte', '<h1>Hello</h1>');
    const hashed = (await listVariants(root))[0].base['src/Hero.svelte'];
    writeFileSync(join(root, 'src/Hero.svelte'), '<h1>Changed</h1>');
    await writeOverride(root, made.id, 'src/Hero.svelte', '<h1>Hello again</h1>');

    expect(readFileSync(join(root, 'src/Hero.svelte'), 'utf8')).toBe('<h1>Changed</h1>');
    expect(await overrideOf(root, made.id, 'src/Hero.svelte')).toBe('<h1>Hello again</h1>');
    expect((await listVariants(root))[0].base['src/Hero.svelte']).toBe(hashed);
    expect(await overridesOf(root, made.id)).toEqual(['src/Hero.svelte']);
  });

  it('refuses a file outside the project and a bad id', async () => {
    const root = project({});
    const made = await createVariant(root, { name: 'a', routes: [] });

    await expect(writeOverride(root, made.id, '../x', 'x')).rejects.toThrow(VariantError.OutsideProject);
    await expect(writeOverride(root, made.id, '/etc/passwd', 'x')).rejects.toThrow(VariantError.OutsideProject);
    await expect(writeOverride(root, '../x', 'a.txt', 'x')).rejects.toThrow(VariantError.BadId);
    expect(await overrideOf(root, 'missing', 'a.txt')).toBeNull();
  });

  it('plans the real changes of a variant when the base did not move', async () => {
    const root = project({ 'src/Hero.svelte': '<h1>Hi</h1>' });
    const made = await createVariant(root, { name: 'a', routes: ['/'] });
    await writeOverride(root, made.id, 'src/Hero.svelte', '<h1>Hello</h1>');
    await writeOverride(root, made.id, 'src/New.svelte', '<p>new</p>');

    expect(await applyPlan(root, made.id)).toEqual({
      ok: true,
      changes: [
        { path: 'src/Hero.svelte', before: '<h1>Hi</h1>', after: '<h1>Hello</h1>' },
        { path: 'src/New.svelte', before: '', after: '<p>new</p>' }
      ]
    });
  });

  it('refuses to apply over a file that changed since the variant began', async () => {
    const root = project({ 'src/Hero.svelte': '<h1>Hi</h1>' });
    const made = await createVariant(root, { name: 'a', routes: ['/'] });
    await writeOverride(root, made.id, 'src/Hero.svelte', '<h1>Hello</h1>');
    writeFileSync(join(root, 'src/Hero.svelte'), '<h1>Other</h1>');

    expect(await applyPlan(root, made.id)).toEqual({ ok: false, conflicts: ['src/Hero.svelte'] });
  });

  it('refuses to apply a new file that appeared since', async () => {
    const root = project({});
    const made = await createVariant(root, { name: 'a', routes: [] });
    await writeOverride(root, made.id, 'src/New.svelte', '<p>new</p>');
    mkdirSync(join(root, 'src'), { recursive: true });
    writeFileSync(join(root, 'src/New.svelte'), 'mine');

    expect(await applyPlan(root, made.id)).toEqual({ ok: false, conflicts: ['src/New.svelte'] });
  });

  it('discards the whole variant folder', async () => {
    const root = project({ 'a.txt': 'a' });
    const made = await createVariant(root, { name: 'a', routes: [] });
    await writeOverride(root, made.id, 'a.txt', 'b');
    await discardVariant(root, made.id);

    expect(existsSync(join(root, '.feega/variants', made.id))).toBe(false);
    expect(await listVariants(root)).toEqual([]);
  });
});
