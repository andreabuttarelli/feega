import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlan, createVariant, discardVariant, listVariants, overrideOf, overridesOf, setShared, VariantError, writeOverride } from './variants-store.ts';

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'variants-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

describe('design variants store', () => {
  it('keeps the base of every file written at the same time', async () => {
    const root = project({});
    const made = await createVariant(root, { name: 'Parallel', routes: ['/'] });
    const files = ['a.txt', 'b.txt', 'c.txt', 'd.txt'];

    await Promise.all(files.map((file) => writeOverride(root, made.id, file, file)));

    const [read] = await listVariants(root);
    expect(Object.keys(read.base).sort()).toEqual(files);
  });

  it('creates an empty variant with a manifest and a gitignore for the folder', async () => {
    const root = project({});
    const made = await createVariant(root, { name: 'Bold hero', routes: ['/'] });

    expect(made).toMatchObject({ name: 'Bold hero', routes: ['/'], base: {} });
    expect(made.id).toBe('bold-hero');
    expect(await listVariants(root)).toEqual([made]);
    expect(made.shared).toBe(false);
    expect(readFileSync(join(root, '.feega/variants/.gitignore'), 'utf8')).toBe('/bold-hero/\n');
  });

  it('starts a variant shared when asked, leaving it out of the gitignore', async () => {
    const root = project({});
    const made = await createVariant(root, { name: 'Team', routes: ['/'], shared: true });

    expect(made.shared).toBe(true);
    expect((await listVariants(root))[0].shared).toBe(true);
    expect(readFileSync(join(root, '.feega/variants/.gitignore'), 'utf8')).toBe('');
  });

  it('lists only the local variants in the gitignore, and rewrites it on every share change', async () => {
    const root = project({});
    const a = await createVariant(root, { name: 'a', routes: ['/'] });
    const b = await createVariant(root, { name: 'b', routes: ['/'] });
    const ignore = () => readFileSync(join(root, '.feega/variants/.gitignore'), 'utf8');

    await setShared(root, a.id, true);
    expect(ignore()).toBe('/b/\n');
    expect((await listVariants(root)).map((m) => m.shared)).toEqual([true, false]);

    await setShared(root, b.id, true);
    await setShared(root, a.id, false);
    expect(ignore()).toBe('/a/\n');
  });

  it('lets git see a shared variant and keeps a local one out', async () => {
    const root = project({});
    const local = await createVariant(root, { name: 'local', routes: ['/'] });
    const team = await createVariant(root, { name: 'team', routes: ['/'] });
    await setShared(root, team.id, true);
    await writeOverride(root, team.id, 'src/a.svelte', 'x');
    await writeOverride(root, local.id, 'src/a.svelte', 'x');
    execFileSync('git', ['init', '-q'], { cwd: root });

    const status = execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: root }).toString();

    expect(status).toContain('.feega/variants/team/manifest.json');
    expect(status).toContain('.feega/variants/team/files/src/a.svelte');
    expect(status).not.toContain('local');
  });

  it('rewrites the old ignore-everything gitignore', async () => {
    const root = project({});
    const made = await createVariant(root, { name: 'old', routes: ['/'] });
    writeFileSync(join(root, '.feega/variants/.gitignore'), '*\n');
    const manifest = JSON.parse(readFileSync(join(root, '.feega/variants', made.id, 'manifest.json'), 'utf8'));
    delete manifest.shared;
    writeFileSync(join(root, '.feega/variants', made.id, 'manifest.json'), JSON.stringify(manifest));

    expect((await listVariants(root))[0].shared).toBe(false);

    expect(readFileSync(join(root, '.feega/variants/.gitignore'), 'utf8')).toBe('/old/\n');
  });

  it('keeps a pulled shared variant out of the ignore list of a teammate who has local ones', async () => {
    const root = project({});
    const mine = await createVariant(root, { name: 'mine', routes: ['/'] });
    writeFileSync(join(root, '.feega/variants/.gitignore'), '');

    await listVariants(root);

    expect(readFileSync(join(root, '.feega/variants/.gitignore'), 'utf8')).toBe(`/${mine.id}/\n`);
  });

  it('refuses to share a variant that does not exist', async () => {
    const root = project({});

    await expect(setShared(root, 'nope', true)).rejects.toThrow(VariantError.Unknown);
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

  it('drops a discarded variant from the gitignore', async () => {
    const root = project({});
    const a = await createVariant(root, { name: 'a', routes: [] });
    await createVariant(root, { name: 'b', routes: [] });
    await discardVariant(root, a.id);

    expect(readFileSync(join(root, '.feega/variants/.gitignore'), 'utf8')).toBe('/b/\n');
  });

  it('takes the id from the folder, not from a manifest that claims another', async () => {
    const root = project({ '.feega/variants/hero/manifest.json': JSON.stringify({ id: '../..', name: 'Hero', routes: ['/'], base: {}, createdAt: 1, shared: true }) });

    const listed = await listVariants(root);

    expect(listed.map((m) => m.id)).toEqual(['hero']);
  });
});
