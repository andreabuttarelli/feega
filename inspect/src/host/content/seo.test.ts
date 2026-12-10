import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Framework, Origin, SeoKey } from '@feega/site-text/seo/index';
import { seoRead, seoWritten } from './seo';

const FIXTURES = fileURLToPath(new URL('../../../test/fixtures/', import.meta.url));

const copied = (name: string) => {
  const root = mkdtempSync(join(tmpdir(), 'seo-'));
  cpSync(join(FIXTURES, name), root, { recursive: true, filter: (path) => !/(^|\/)(node_modules|\.next|\.svelte-kit)(\/|$)/.test(path) });

  return root;
};

describe('page metadata on disk', () => {
  it('reads the sveltekit page and writes the head through the edit history', async () => {
    const root = copied('sveltekit-css');
    const seo = await seoRead(root, '/about', {});
    const ask = { route: '/about', changes: { [SeoKey.Title]: 'About us', [SeoKey.Description]: 'Who we are' }, context: {} };
    const written = await seoWritten(root, ask);

    expect(seo).toMatchObject({ framework: Framework.SvelteKit, file: 'src/routes/about/+page.svelte' });
    expect(written).toMatchObject({ ok: true, changes: [{ path: 'src/routes/about/+page.svelte', after: expect.stringContaining('<title>About us</title>') }] });
    expect((await seoRead(root, '/about', {}))!.fields.find((field) => field.key === SeoKey.Title)).toMatchObject({ origin: Origin.Absent });
  });

  it('reports a page it cannot find', async () => {
    const root = copied('sveltekit-css');
    writeFileSync(join(root, 'note.txt'), 'x');

    expect(await seoRead(root, '/nope', {})).toBeNull();
  });
});
