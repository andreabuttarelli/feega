import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EntryOp } from '../../../../packages/md-collections/src/types';
import { collectionsHost } from './collections-host';

const CONFIG = `const blog = defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/content/blog' }), schema: z.object({ title: z.string(), pubDate: z.coerce.date(), draft: z.boolean().default(false) }) }); export const collections = { blog };`;
const POST = '---\ntitle: Hello\npubDate: 2024-01-02\ndraft: false\n---\n\nBody\n';

let root = '';

async function put(path: string, text: string) {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

const host = () => collectionsHost({ root: () => root, appRoot: () => root, today: () => '2026-12-09', saveImage: async (_, name) => ({ ok: true as const, url: `/uploads/${name}` }), showImage: async (_, src) => ({ ok: true as const, url: `data:shown${src}` }) });

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-collections-'));
  await put('src/content.config.ts', CONFIG);
  await put('src/content/blog/hello.md', POST);
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe('collectionsHost', () => {
  it('lists collections with their entries', async () => {
    const list = await host().list();

    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'blog', dir: 'src/content/blog' });
    expect(list[0].entries).toEqual([{ path: 'src/content/blog/hello.md', slug: 'hello', title: 'Hello', date: '2024-01-02', draft: false, locale: null }]);
  });

  it('reads and writes an entry of a collection', async () => {
    const h = host();
    const text = POST.replace('Hello', 'Changed');

    expect(await h.answer({ op: EntryOp.Read, path: 'src/content/blog/hello.md' })).toEqual({ ok: true, text: POST });
    expect(await h.answer({ op: EntryOp.Write, path: 'src/content/blog/hello.md', text })).toEqual({ ok: true });
    expect(await readFile(join(root, 'src/content/blog/hello.md'), 'utf8')).toBe(text);
  });

  it('creates a new post in the right folder with the schema defaults', async () => {
    const reply = await host().answer({ op: EntryOp.Create, collection: 'src/content/blog', title: 'My new post' });

    expect(reply).toMatchObject({ ok: true, path: 'src/content/blog/my-new-post.md' });
    expect(await readFile(join(root, 'src/content/blog/my-new-post.md'), 'utf8')).toBe('---\ntitle: My new post\npubDate: 2026-12-09\ndraft: true\n---\n\n');
  });

  it('deletes an entry', async () => {
    expect(await host().answer({ op: EntryOp.Remove, path: 'src/content/blog/hello.md' })).toEqual({ ok: true });
    expect((await host().list())[0].entries).toEqual([]);
  });

  it('refuses a Windows-style climb out of the collection', async () => {
    const h = host();

    expect(await h.answer({ op: EntryOp.Write, path: 'src/content/blog/..\\..\\..\\x.md', text: 'y' })).toMatchObject({ ok: false });
    expect(await h.answer({ op: EntryOp.Read, path: 'C:\\secret\\x.md' })).toMatchObject({ ok: false });
  });

  it('refuses a path outside every collection', async () => {
    await put('secret.md', 'x');
    const h = host();

    expect(await h.answer({ op: EntryOp.Write, path: 'secret.md', text: 'y' })).toMatchObject({ ok: false });
    expect(await h.answer({ op: EntryOp.Write, path: 'src/content/blog/../../../x.md', text: 'y' })).toMatchObject({ ok: false });
    expect(await h.answer({ op: EntryOp.Remove, path: 'src/content.config.ts' })).toMatchObject({ ok: false });
    expect(await readFile(join(root, 'secret.md'), 'utf8')).toBe('x');
  });

  it('shows an image of the project by its root-relative path', async () => {
    expect(await host().answer({ op: EntryOp.Image, src: '/images/a.webp' })).toEqual({ ok: true, url: 'data:shown/images/a.webp' });
  });

  it('saves an uploaded image through the existing image path', async () => {
    expect(await host().answer({ op: EntryOp.Upload, name: 'a.png', data: 'AAAA' })).toEqual({ ok: true, url: '/uploads/a.png' });
  });
});

describe('collectionsHost with locales', () => {
  beforeEach(async () => {
    for (const code of ['en', 'it']) {
      for (const slug of ['a', 'b']) {
        await put(`wiki/${code}/cultura/${slug}.md`, `---\ntitle: ${slug} ${code}\ndate: 2024-01-02\n---\n\nBody\n`);
      }
    }
  });

  it('lists one collection per name with every locale entry tagged', async () => {
    const wiki = (await host().list()).filter((one) => one.name === 'cultura');

    expect(wiki).toHaveLength(1);
    expect(wiki[0].entries.map((one) => one.locale).sort()).toEqual(['en', 'en', 'it', 'it']);
  });

  it('reads an entry of a secondary locale', async () => {
    expect(await host().answer({ op: EntryOp.Read, path: 'wiki/it/cultura/a.md' })).toMatchObject({ ok: true });
  });

  it('creates a post in the asked locale', async () => {
    const reply = await host().answer({ op: EntryOp.Create, collection: 'wiki/en/cultura', title: 'Nuovo', locale: 'it' });

    expect(reply).toMatchObject({ ok: true, path: 'wiki/it/cultura/nuovo.md' });
  });
});

describe('collectionsHost containment', () => {
  it('writes no entry outside the project, whatever the config or the locale says', async () => {
    const outside = `${root}-outside`;
    await put('src/content.config.ts', CONFIG.replace('./src/content/blog', `../${outside.split('/').pop()}/blog`));
    const h = host();

    const first = await h.answer({ op: EntryOp.Create, collection: `../${outside.split('/').pop()}/blog`, title: 'Escape' }).catch(() => ({ ok: false }));
    const second = await h.answer({ op: EntryOp.Create, collection: 'src/content/blog', title: 'Escape', locale: '../../..' }).catch(() => ({ ok: false as const, path: undefined }));

    expect(first.ok).toBe(false);
    expect(second.ok === false || second.path?.startsWith('src/content/blog/')).toBe(true);
    await expect(readFile(join(outside, 'blog/escape.md'), 'utf8')).rejects.toThrow();
    await rm(outside, { recursive: true, force: true });
  });
});

describe('collectionsHost speed', () => {
  const SETS = 20;
  const FILES = 150;
  const READS = 10;
  const BUDGET_MS = 300;

  it('opens entries without detecting the collections again each time', async () => {
    for (let set = 0; set < SETS; set += 1) {
      for (let file = 0; file < FILES; file += 1) {
        await put(`content/set${set}/post-${file}.md`, `---\ntitle: P${file}\ndate: 2024-01-02\n---\n\nBody\n`);
      }
    }
    const h = host();
    await h.answer({ op: EntryOp.Read, path: 'content/set0/post-0.md' });

    const started = Date.now();
    for (let n = 0; n < READS; n += 1) {
      await h.answer({ op: EntryOp.Read, path: `content/set${n}/post-${n}.md` });
    }

    expect(Date.now() - started).toBeLessThan(BUDGET_MS);
  });
});
