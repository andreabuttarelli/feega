import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { overrideOf, listVariants } from '../../../packages/source-map/src/variants-store';
import { variantTools } from './variant-tools';

function project(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'variant-tools-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return { root, tools: variantTools(root) };
}

describe('agent tools for page variants', () => {
  it('creates a variant, writes into it and lists it, leaving the real file alone', async () => {
    const { root, tools } = project({ 'src/Hero.svelte': '<h1>Hi</h1>\n' });

    const made = (await tools.feega_variant_create.run({ name: 'Bold', route: '/' })) as { id: string };
    await tools.feega_variant_write.run({ id: made.id, file: 'src/Hero.svelte', content: '<h1>Bold</h1>\n' });

    expect(await overrideOf(root, made.id, 'src/Hero.svelte')).toBe('<h1>Bold</h1>\n');
    expect(readFileSync(join(root, 'src/Hero.svelte'), 'utf8')).toBe('<h1>Hi</h1>\n');
    expect(await tools.feega_variant_list.run({})).toEqual({ variants: [expect.objectContaining({ id: made.id, name: 'Bold', routes: ['/'], files: ['src/Hero.svelte'] })] });
  });

  it('applies the variant to the real files and removes it', async () => {
    const { root, tools } = project({ 'src/Hero.svelte': '<h1>Hi</h1>\n' });
    const made = (await tools.feega_variant_create.run({ name: 'Bold', route: '/' })) as { id: string };
    await tools.feega_variant_write.run({ id: made.id, file: 'src/Hero.svelte', content: '<h1>Bold</h1>\n' });

    expect(await tools.feega_variant_apply.run({ id: made.id })).toEqual({ applied: ['src/Hero.svelte'] });

    expect(readFileSync(join(root, 'src/Hero.svelte'), 'utf8')).toBe('<h1>Bold</h1>\n');
    expect(await tools.feega_variant_list.run({})).toEqual({ variants: [] });
  });

  it('refuses to apply over a file that changed, and keeps the variant', async () => {
    const { root, tools } = project({ 'src/Hero.svelte': '<h1>Hi</h1>\n' });
    const made = (await tools.feega_variant_create.run({ name: 'Bold', route: '/' })) as { id: string };
    await tools.feega_variant_write.run({ id: made.id, file: 'src/Hero.svelte', content: '<h1>Bold</h1>\n' });
    writeFileSync(join(root, 'src/Hero.svelte'), '<h1>Other</h1>\n');

    await expect(tools.feega_variant_apply.run({ id: made.id })).rejects.toThrow('src/Hero.svelte changed since this variant began');

    expect(readFileSync(join(root, 'src/Hero.svelte'), 'utf8')).toBe('<h1>Other</h1>\n');
    expect(((await tools.feega_variant_list.run({})) as { variants: unknown[] }).variants).toHaveLength(1);
  });

  it('discards a variant', async () => {
    const { tools } = project({});
    const made = (await tools.feega_variant_create.run({ name: 'Bold', route: '/' })) as { id: string };

    await tools.feega_variant_discard.run({ id: made.id });

    expect(await tools.feega_variant_list.run({})).toEqual({ variants: [] });
  });

  it('refuses a file outside the project', async () => {
    const { tools } = project({});
    const made = (await tools.feega_variant_create.run({ name: 'Bold', route: '/' })) as { id: string };

    await expect(tools.feega_variant_write.run({ id: made.id, file: '../x', content: 'x' })).rejects.toThrow('outside the project');
  });

  it('creates a variant already shared and lists the flag', async () => {
    const { tools } = project({});

    const made = (await tools.feega_variant_create.run({ name: 'Team', route: '/', shared: true })) as { id: string; shared: boolean };

    expect(made.shared).toBe(true);
    expect(await tools.feega_variant_list.run({})).toEqual({ variants: [expect.objectContaining({ id: made.id, shared: true })] });
  });

  it('keeps a new variant local unless told otherwise', async () => {
    const { tools } = project({});

    const made = (await tools.feega_variant_create.run({ name: 'Mine', route: '/' })) as { shared: boolean };

    expect(made.shared).toBe(false);
  });

  it('shares a variant with the team and takes it back', async () => {
    const { root, tools } = project({});
    const made = (await tools.feega_variant_create.run({ name: 'Bold', route: '/' })) as { id: string };

    expect(await tools.feega_variant_share.run({ id: made.id, shared: true })).toEqual({ id: made.id, shared: true });
    expect((await listVariants(root))[0].shared).toBe(true);
    expect(await tools.feega_variant_share.run({ id: made.id, shared: false })).toEqual({ id: made.id, shared: false });
    expect((await listVariants(root))[0].shared).toBe(false);
  });

  it('shares when the flag is left out', async () => {
    const { tools } = project({});
    const made = (await tools.feega_variant_create.run({ name: 'Bold', route: '/' })) as { id: string };

    expect(await tools.feega_variant_share.run({ id: made.id })).toEqual({ id: made.id, shared: true });
  });

  it('refuses to share a variant that does not exist', async () => {
    const { tools } = project({});

    await expect(tools.feega_variant_share.run({ id: 'nope' })).rejects.toThrow('unknown variant');
  });
});
