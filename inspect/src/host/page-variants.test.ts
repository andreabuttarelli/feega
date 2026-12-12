import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { overrideOf, writeOverride, listVariants } from '../../../packages/source-map/src/variants-store';
import { pageVariants } from './page-variants';

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'page-variants-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src/Page.svelte'), '<h1>Hi</h1>\n');

  return root;
}

function manager(root: string, supported = true) {
  const closed: string[] = [];
  const applied: { route: string; paths: string[] }[] = [];
  const made = pageVariants({
    root: () => root,
    upstream: () => 'http://127.0.0.1:5000',
    supported: () => supported,
    proxy: async (_upstream, variant) => ({ url: `http://proxy/${variant}/`, close: () => void closed.push(variant) }),
    write: async (route, changes) => {
      applied.push({ route, paths: changes.map((c) => c.path) });
      for (const c of changes) {
        writeFileSync(join(root, c.path), c.after);
      }

      return { ok: true as const, path: '', written: '' };
    }
  });

  return { made, closed, applied };
}

describe('page variants of a project', () => {
  it('creates a variant, makes it the active one and gives it a preview address', async () => {
    const { made } = manager(project());

    const row = await made.create('Bold hero', '/');
    const view = await made.view();

    expect(made.active()).toBe(row.id);
    expect(view.rows).toEqual([expect.objectContaining({ id: row.id, name: 'Bold hero', url: `http://proxy/${row.id}/`, files: 0 })]);
    expect(view.supported).toBe(true);
  });

  it('goes back to the base when no variant is picked', async () => {
    const { made } = manager(project());
    await made.create('a', '/');

    made.use(null);

    expect(made.active()).toBeNull();
  });

  it('refuses to use a variant that does not exist', async () => {
    const { made } = manager(project());

    await expect(made.use('nope')).rejects.toThrow();
  });

  it('applies the variant as one change to the real files, then drops it', async () => {
    const root = project();
    const { made, applied, closed } = manager(root);
    const row = await made.create('a', '/');
    await writeOverride(root, row.id, 'src/Page.svelte', '<h1>Hello</h1>\n');

    const out = await made.apply(row.id);

    expect(out).toEqual({ ok: true });
    expect(applied).toEqual([{ route: '/', paths: ['src/Page.svelte'] }]);
    expect(readFileSync(join(root, 'src/Page.svelte'), 'utf8')).toBe('<h1>Hello</h1>\n');
    expect(await listVariants(root)).toEqual([]);
    expect(made.active()).toBeNull();
    expect(closed).toEqual([row.id]);
  });

  it('keeps the variant when the real file moved on, and says which file', async () => {
    const root = project();
    const { made } = manager(root);
    const row = await made.create('a', '/');
    await writeOverride(root, row.id, 'src/Page.svelte', '<h1>Hello</h1>\n');
    writeFileSync(join(root, 'src/Page.svelte'), '<h1>Other</h1>\n');

    const out = await made.apply(row.id);

    expect(out).toEqual({ ok: false, reason: 'src/Page.svelte changed since this variant began. Discard the variant or redo it on the new page.' });
    expect(await overrideOf(root, row.id, 'src/Page.svelte')).toBe('<h1>Hello</h1>\n');
    expect(readFileSync(join(root, 'src/Page.svelte'), 'utf8')).toBe('<h1>Other</h1>\n');
  });

  it('discards a variant and its preview address', async () => {
    const root = project();
    const { made, closed } = manager(root);
    const row = await made.create('a', '/');

    await made.discard(row.id);

    expect(await listVariants(root)).toEqual([]);
    expect(made.active()).toBeNull();
    expect(closed).toEqual([row.id]);
  });

  it('says variants are not available when the framework cannot serve them', async () => {
    const { made } = manager(project(), false);

    await expect(made.create('a', '/')).rejects.toThrow('not available');
    expect((await made.view()).supported).toBe(false);
  });
});
