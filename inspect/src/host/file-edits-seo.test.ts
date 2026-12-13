import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Origin, SeoKey } from '@feega/site-text/seo/index';
import { fileEdits } from './file-edits';
import { seoRead } from './content/seo';

const PAGE = 'src/routes/+page.svelte';
const KIT = JSON.stringify({ dependencies: { '@sveltejs/kit': '2', svelte: '5' } });

function kit(page: string): string {
  const root = mkdtempSync(join(tmpdir(), 'seo-tab-'));
  for (const [path, text] of Object.entries({ 'package.json': KIT, [PAGE]: page })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  return root;
}

const WITH_HEAD = '<svelte:head>\n  <title>Old title</title>\n  <meta name="description" content="Old description" />\n</svelte:head>\n\n<main></main>\n';

describe('page seo from the right bar', () => {
  it('writes the title into svelte:head as one history step and undo restores it', async () => {
    const root = kit(WITH_HEAD);
    const edits = fileEdits(root);

    const out = await edits.seo({ route: '/', changes: { [SeoKey.Title]: 'New title' }, context: {} });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, PAGE), 'utf8')).toContain('<title>New title</title>');
    expect(edits.history()).toHaveLength(1);
    expect(edits.history()[0]).toMatchObject({ prop: 'seo', value: SeoKey.Title });

    await edits.undo();

    expect(readFileSync(join(root, PAGE), 'utf8')).toBe(WITH_HEAD);
  });

  it('writes the share title and description as open graph tags', async () => {
    const root = kit(WITH_HEAD);
    const edits = fileEdits(root);

    await edits.seo({ route: '/', changes: { [SeoKey.OgTitle]: 'Shared title', [SeoKey.OgDescription]: 'Shared text' }, context: {} });

    const text = readFileSync(join(root, PAGE), 'utf8');
    expect(text).toContain('<meta property="og:title" content="Shared title" />');
    expect(text).toContain('<meta property="og:description" content="Shared text" />');
  });

  it('reads the share title from the page', async () => {
    const root = kit('<svelte:head>\n  <title>T</title>\n  <meta property="og:title" content="Shared" />\n</svelte:head>\n');

    const seo = await seoRead(root, '/', {});

    expect(seo?.fields.find((field) => field.key === SeoKey.OgTitle)).toMatchObject({ value: 'Shared', origin: Origin.Page });
  });

  it('shows a title computed in code as set by the developer', async () => {
    const root = kit('<script>let { data } = $props();</script>\n<svelte:head>\n  <title>{data.title}</title>\n</svelte:head>\n');

    const seo = await seoRead(root, '/', {});

    expect(seo?.fields.find((field) => field.key === SeoKey.Title)).toMatchObject({ origin: Origin.Locked, note: 'Set by the developer' });
  });

  it('writes a title computed from another module into that module, and undo restores it', async () => {
    const MODULE = "export const HOME_META = {\n  title: 'Old title'\n} as const;\n";
    const PAGE_TEXT = "<script>\n  import { HOME_META } from '$lib/seo';\n</script>\n\n<svelte:head>\n  <title>{HOME_META.title}</title>\n</svelte:head>\n";
    const root = kit(PAGE_TEXT);
    mkdirSync(join(root, 'src/lib'), { recursive: true });
    writeFileSync(join(root, 'src/lib/seo.ts'), MODULE);
    const edits = fileEdits(root);

    expect((await seoRead(root, '/', {}))?.fields.find((field) => field.key === SeoKey.Title)).toMatchObject({ origin: Origin.Traced, value: 'Old title', file: 'src/lib/seo.ts', line: 2 });

    const out = await edits.seo({ route: '/', changes: { [SeoKey.Title]: 'New title' }, context: {} });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, 'src/lib/seo.ts'), 'utf8')).toBe(MODULE.replace('Old title', 'New title'));
    expect(readFileSync(join(root, PAGE), 'utf8')).toBe(PAGE_TEXT);
    expect(edits.history()).toHaveLength(1);

    await edits.undo();

    expect(readFileSync(join(root, 'src/lib/seo.ts'), 'utf8')).toBe(MODULE);
  });
});
