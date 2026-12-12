import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createVariant, writeOverride } from '../../../packages/source-map/src/variants-store';
import { SharedChoice } from './variant-choice';
import { variantToPage } from './variant-page';

const FIXTURES = fileURLToPath(new URL('../../test/fixtures/', import.meta.url));
const HOME = 'src/routes/+page.svelte';
const BENEFITS = 'src/lib/Benefits.svelte';

const copied = (name: string) => {
  const root = mkdtempSync(join(tmpdir(), 'variant-page-'));
  cpSync(join(FIXTURES, name), root, { recursive: true, filter: (path) => !/(^|\/)(node_modules|\.svelte-kit)(\/|$)/.test(path) });

  return root;
};

const put = (root: string, path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

const text = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

async function edited(root: string, files: Record<string, (before: string) => string>, name = 'Variant B') {
  const made = await createVariant(root, { name, routes: ['/'] });
  for (const [path, change] of Object.entries(files)) {
    await writeOverride(root, made.id, path, change(text(root, path)));
  }

  return made.id;
}

const retitled = (before: string) => before.replace('Plan your launch in an afternoon', 'Plan it in minutes');

describe('turning a variant into a page', () => {
  it('writes the SvelteKit route with the variant page and leaves the original alone', async () => {
    const root = copied('sveltekit-css');
    const id = await edited(root, { [HOME]: retitled });

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy });

    expect(out).toMatchObject({ ok: true, route: '/home-b' });
    expect(out.ok && out.changes).toEqual([{ path: 'src/routes/home-b/+page.svelte', before: '', after: expect.stringContaining('Plan it in minutes') }]);
    expect(text(root, HOME)).toContain('Plan your launch in an afternoon');
  });

  it('copies the load files the base has next to the page', async () => {
    const root = copied('sveltekit-css');
    put(root, 'src/routes/+page.ts', 'export const prerender = true;\n');
    put(root, 'src/routes/+page.server.ts', 'export const load = () => ({});\n');
    const id = await edited(root, { [HOME]: retitled, 'src/routes/+page.server.ts': () => 'export const load = () => ({ b: 1 });\n' });

    const out = await variantToPage(root, { id, route: 'home-b', shared: SharedChoice.Copy });

    expect(out.ok && out.changes.map((c) => [c.path, c.after])).toEqual([
      ['src/routes/home-b/+page.svelte', expect.stringContaining('Plan it in minutes')],
      ['src/routes/home-b/+page.ts', 'export const prerender = true;\n'],
      ['src/routes/home-b/+page.server.ts', 'export const load = () => ({ b: 1 });\n']
    ]);
  });

  it('points relative imports at the same files from the deeper folder', async () => {
    const root = copied('sveltekit-css');
    put(root, 'src/routes/hero.ts', 'export const hero = 1;\n');
    put(root, HOME, `<script>\nimport { hero } from './hero';\nimport Faq from '../lib/Faq.svelte';\n</script>\n<h1>{hero}</h1>\n`);
    const id = await edited(root, { [HOME]: (before) => before.replace('{hero}', 'two') });

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy });

    expect(out.ok && out.changes[0].after).toContain(`from '../hero'`);
    expect(out.ok && out.changes[0].after).toContain(`from '../../lib/Faq.svelte'`);
  });

  it('refuses a route that exists', async () => {
    const root = copied('sveltekit-css');
    const id = await edited(root, { [HOME]: retitled });

    expect(await variantToPage(root, { id, route: '/about', shared: SharedChoice.Copy })).toEqual({ ok: false, reason: '/about already exists' });
  });

  it('refuses a dynamic or empty route', async () => {
    const root = copied('sveltekit-css');
    const id = await edited(root, { [HOME]: retitled });

    expect(await variantToPage(root, { id, route: '/[slug]', shared: SharedChoice.Copy })).toMatchObject({ ok: false });
    expect(await variantToPage(root, { id, route: '/', shared: SharedChoice.Copy })).toMatchObject({ ok: false });
  });

  it('refuses when the real page changed since the variant began, as apply does', async () => {
    const root = copied('sveltekit-css');
    const id = await edited(root, { [HOME]: retitled });
    put(root, HOME, '<h1>Someone else</h1>\n');

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy });

    expect(out).toMatchObject({ ok: false, reason: expect.stringContaining('changed since this variant began') });
  });

  it('copies a changed component for the new page and imports the copy', async () => {
    const root = copied('sveltekit-css');
    const id = await edited(root, { [HOME]: retitled, [BENEFITS]: (before) => `${before}<p>extra</p>\n` });

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy });

    expect(out.ok && out.changes.map((c) => c.path)).toEqual(['src/routes/home-b/+page.svelte', 'src/lib/BenefitsVariantB.svelte']);
    expect(out.ok && out.changes[0].after).toContain('$lib/BenefitsVariantB.svelte');
    expect(out.ok && out.changes[0].after).not.toContain('$lib/Benefits.svelte');
    expect(out.ok && out.changes[1].after).toContain('<p>extra</p>');
    expect(text(root, BENEFITS)).not.toContain('<p>extra</p>');
  });

  it('applies a changed component everywhere when asked', async () => {
    const root = copied('sveltekit-css');
    const id = await edited(root, { [HOME]: retitled, [BENEFITS]: (before) => `${before}<p>extra</p>\n` });

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Everywhere });

    expect(out.ok && out.changes.map((c) => c.path)).toEqual(['src/routes/home-b/+page.svelte', BENEFITS]);
    expect(out.ok && out.changes[0].after).toContain('$lib/Benefits.svelte');
    expect(out.ok && out.changes[1]).toMatchObject({ before: text(root, BENEFITS), after: expect.stringContaining('<p>extra</p>') });
  });

  it('copies the components a copied component imports', async () => {
    const root = copied('sveltekit-css');
    put(root, 'src/lib/Card.svelte', '<b>card</b>\n');
    put(root, BENEFITS, `<script>\nimport Card from './Card.svelte';\n</script>\n<Card />\n`);
    const id = await edited(root, { [HOME]: retitled, [BENEFITS]: (before) => `${before}<i>x</i>\n`, 'src/lib/Card.svelte': () => '<b>new card</b>\n' });

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy });

    expect(out.ok && out.changes.map((c) => c.path).sort()).toEqual(['src/lib/BenefitsVariantB.svelte', 'src/lib/CardVariantB.svelte', 'src/routes/home-b/+page.svelte']);
    expect(out.ok && out.changes.find((c) => c.path.endsWith('BenefitsVariantB.svelte'))!.after).toContain(`./CardVariantB.svelte`);
  });

  it('applies in place what the new page does not import, even when copying', async () => {
    const root = copied('sveltekit-css');
    const id = await edited(root, { [HOME]: retitled, 'src/routes/+layout.svelte': (before) => `${before}<!-- b -->\n` });

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy });

    expect(out.ok && out.changes.map((c) => c.path)).toEqual(['src/routes/home-b/+page.svelte', 'src/routes/+layout.svelte']);
  });

  it('refuses when a component copy would overwrite a file', async () => {
    const root = copied('sveltekit-css');
    put(root, 'src/lib/BenefitsVariantB.svelte', '<p>mine</p>\n');
    const id = await edited(root, { [HOME]: retitled, [BENEFITS]: (before) => `${before}<p>extra</p>\n` });

    expect(await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy })).toEqual({ ok: false, reason: 'src/lib/BenefitsVariantB.svelte already exists' });
  });

  it('writes an Astro page next to the others', async () => {
    const root = copied('astro-css');
    const id = await createVariant(root, { name: 'Variant B', routes: ['/'] }).then((m) => m.id);
    await writeOverride(root, id, 'src/pages/index.astro', text(root, 'src/pages/index.astro').replace(/<h1([^>]*)>[^<]*/, '<h1$1>Changed'));

    const out = await variantToPage(root, { id, route: '/home-b', shared: SharedChoice.Copy });

    expect(out.ok && out.changes).toEqual([{ path: 'src/pages/home-b.astro', before: '', after: expect.stringContaining('Changed') }]);
    expect(existsSync(join(root, 'src/pages/home-b.astro'))).toBe(false);
  });

  it('says so when the project routes in a router config', async () => {
    const root = copied('react-router-css');
    const made = await createVariant(root, { name: 'Variant B', routes: ['/'] });

    expect(await variantToPage(root, { id: made.id, route: '/home-b', shared: SharedChoice.Copy })).toMatchObject({ ok: false, reason: expect.stringContaining('router') });
  });

  it('refuses an unknown variant', async () => {
    expect(await variantToPage(copied('sveltekit-css'), { id: 'nope', route: '/x', shared: SharedChoice.Copy })).toEqual({ ok: false, reason: 'unknown variant' });
  });
});
