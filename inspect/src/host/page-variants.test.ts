import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createVariant, overrideOf, writeOverride, listVariants } from '../../../packages/source-map/src/variants-store';
import { Framework } from '@feega/dev-run/run-plan';
import { pageVariants, variantsSupported } from './page-variants';
import { SharedChoice } from './variant-choice';

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'page-variants-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src/Page.svelte'), '<h1>Hi</h1>\n');
  mkdirSync(join(root, 'src/routes'), { recursive: true });
  writeFileSync(join(root, 'src/routes/+page.svelte'), '<h1>Hi</h1>\n');
  writeFileSync(join(root, 'package.json'), '{"devDependencies":{"@sveltejs/kit":"2"}}');

  return root;
}

function manager(root: string, supported = true) {
  const closed: string[] = [];
  const applied: { route: string; paths: string[] }[] = [];
  const activeAtWrite: (string | null)[] = [];
  const made = pageVariants({
    root: () => root,
    upstream: () => 'http://127.0.0.1:5000',
    supported: () => supported,
    proxy: async (_upstream, variant) => ({ url: `http://proxy/${variant}/`, close: () => void closed.push(variant) }),
    write: async (route, changes) => {
      applied.push({ route, paths: changes.map((c) => c.path) });
      activeAtWrite.push(made.active());
      for (const c of changes) {
        mkdirSync(dirname(join(root, c.path)), { recursive: true });
        writeFileSync(join(root, c.path), c.after);
      }

      return { ok: true as const, path: '', written: '' };
    }
  });

  return { made, closed, applied, activeAtWrite };
}

describe('page variants of a project', () => {
  it('creates a variant, makes it the active one and gives it a preview address', async () => {
    const { made } = manager(project());

    const row = await made.create('Bold hero', '/');
    const view = await made.view();

    expect(made.active()).toBe(row.id);
    expect(view.rows).toEqual([expect.objectContaining({ id: row.id, name: 'Bold hero', url: `http://proxy/${row.id}/`, files: 0, shared: false })]);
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

  it('saves the variant as a new page in one change, then drops the variant', async () => {
    const root = project();
    const { made, applied, closed, activeAtWrite } = manager(root);
    const row = await made.create('Variant B', '/');
    await writeOverride(root, row.id, 'src/routes/+page.svelte', '<h1>Hello</h1>\n');

    const out = await made.toPage(row.id, '/home-b', SharedChoice.Copy);

    expect(out).toEqual({ ok: true, route: '/home-b' });
    expect(applied).toEqual([{ route: '/home-b', paths: ['src/routes/home-b/+page.svelte'] }]);
    expect(readFileSync(join(root, 'src/routes/home-b/+page.svelte'), 'utf8')).toBe('<h1>Hello</h1>\n');
    expect(readFileSync(join(root, 'src/routes/+page.svelte'), 'utf8')).toBe('<h1>Hi</h1>\n');
    expect(await listVariants(root)).toEqual([]);
    expect(made.active()).toBeNull();
    expect(closed).toEqual([row.id]);
    expect(activeAtWrite).toEqual([null]);
  });

  it('keeps the variant when the new page cannot be saved', async () => {
    const root = project();
    mkdirSync(join(root, 'src/routes/about'), { recursive: true });
    writeFileSync(join(root, 'src/routes/about/+page.svelte'), '<h1>About</h1>\n');
    const { made, applied } = manager(root);
    const row = await made.create('Variant B', '/');

    const out = await made.toPage(row.id, '/about', SharedChoice.Copy);

    expect(out).toEqual({ ok: false, reason: '/about already exists' });
    expect(applied).toEqual([]);
    expect(made.active()).toBe(row.id);
    expect(await listVariants(root)).toHaveLength(1);
  });

  it('counts the files a variant changes besides its page', async () => {
    const root = project();
    const { made } = manager(root);
    const row = await made.create('Variant B', '/');
    await writeOverride(root, row.id, 'src/routes/+page.svelte', '<h1>Hello</h1>\n');
    await writeOverride(root, row.id, 'src/Page.svelte', '<h1>Hello</h1>\n');

    expect((await made.view()).rows[0]).toMatchObject({ files: 2, components: 1 });
  });

  it('shares a variant with the team and shows the flag in the view', async () => {
    const root = project();
    const { made } = manager(root);
    const row = await made.create('a', '/');

    await made.share(row.id, true);

    expect((await made.view()).rows[0].shared).toBe(true);
    expect((await listVariants(root))[0].shared).toBe(true);
  });

  it('refuses to share a variant that does not exist', async () => {
    const { made } = manager(project());

    await expect(made.share('nope', true)).rejects.toThrow('unknown variant');
  });

  it('discards a shared variant like a local one', async () => {
    const root = project();
    const { made, closed } = manager(root);
    const row = await made.create('a', '/');
    await made.share(row.id, true);

    await made.discard(row.id);

    expect(await listVariants(root)).toEqual([]);
    expect(closed).toEqual([row.id]);
  });

  it('tells the editor when a variant appears in the folder, as after a pull or an agent run', async () => {
    const root = project();
    const { made } = manager(root);
    const changed = vi.fn();
    const watching = made.watch(changed);

    await createVariant(root, { name: 'From a teammate', routes: ['/'], shared: true });

    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    expect((await made.view()).rows.map((r) => r.name)).toEqual(['From a teammate']);
    watching.dispose();
  });

  it('tells the editor when a variant folder is removed by a pull', async () => {
    const root = project();
    const row = await createVariant(root, { name: 'Gone', routes: ['/'], shared: true });
    const { made } = manager(root);
    const changed = vi.fn();
    const watching = made.watch(changed);

    rmSync(join(root, '.feega/variants', row.id), { recursive: true });

    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    watching.dispose();
  });

  it('stays quiet about files outside the variants folder', async () => {
    const root = project();
    const { made } = manager(root);
    const changed = vi.fn();
    const watching = made.watch(changed);

    writeFileSync(join(root, 'src/Page.svelte'), '<h1>Other</h1>\n');
    await new Promise((done) => setTimeout(done, 400));

    expect(changed).not.toHaveBeenCalled();
    watching.dispose();
  });

  it('leaves a variant that a pull removed while it was open', async () => {
    const root = project();
    const { made, closed } = manager(root);
    const row = await made.create('a', '/');
    rmSync(join(root, '.feega/variants', row.id), { recursive: true });

    const view = await made.view();

    expect(view.active).toBeNull();
    expect(made.active()).toBeNull();
    expect(closed).toEqual([row.id]);
  });

  it('offers variants to Next.js apps and not yet to Gatsby or Nuxt', () => {
    expect(variantsSupported(Framework.Next)).toBe(true);
    expect(variantsSupported(Framework.Gatsby)).toBe(false);
    expect(variantsSupported(Framework.Nuxt)).toBe(false);
  });

  it('refreshes a preview that has its own copy of the project when its variant is chosen', async () => {
    const root = project();
    const synced: string[] = [];
    const made = pageVariants({
      root: () => root,
      upstream: () => 'http://127.0.0.1:5000',
      supported: () => true,
      proxy: async (_upstream, variant) => ({ url: `http://proxy/${variant}/`, close: () => undefined, sync: async () => void synced.push(variant) }),
      write: async () => ({ ok: true as const, path: '', written: '' })
    });
    const row = await made.create('a', '/');
    synced.length = 0;

    await made.use(row.id);

    expect(synced).toEqual([row.id]);
  });

  it('previews only as many variants as the framework can afford, the active one first', async () => {
    const root = project();
    const made = pageVariants({
      root: () => root,
      upstream: () => 'http://127.0.0.1:5000',
      supported: () => true,
      previews: () => 2,
      proxy: async (_upstream, variant) => ({ url: `http://proxy/${variant}/`, close: () => undefined }),
      write: async () => ({ ok: true as const, path: '', written: '' })
    });
    await made.create('a', '/');
    await made.create('b', '/');
    await made.create('c', '/');

    const urls = (await made.view()).rows.map((r) => r.url);

    expect(urls).toEqual([null, 'http://proxy/b/', 'http://proxy/c/']);
  });
});
