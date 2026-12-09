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

const host = () => collectionsHost({ root: () => root, appRoot: () => root, today: () => '2026-12-09', saveImage: async (_, name) => ({ ok: true as const, url: `/uploads/${name}` }) });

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
    expect(list[0].entries).toEqual([{ path: 'src/content/blog/hello.md', slug: 'hello', title: 'Hello', date: '2024-01-02', draft: false }]);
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

  it('refuses a path outside every collection', async () => {
    await put('secret.md', 'x');
    const h = host();

    expect(await h.answer({ op: EntryOp.Write, path: 'secret.md', text: 'y' })).toMatchObject({ ok: false });
    expect(await h.answer({ op: EntryOp.Write, path: 'src/content/blog/../../../x.md', text: 'y' })).toMatchObject({ ok: false });
    expect(await h.answer({ op: EntryOp.Remove, path: 'src/content.config.ts' })).toMatchObject({ ok: false });
    expect(await readFile(join(root, 'secret.md'), 'utf8')).toBe('x');
  });

  it('saves an uploaded image through the existing image path', async () => {
    expect(await host().answer({ op: EntryOp.Upload, name: 'a.png', data: 'AAAA' })).toEqual({ ok: true, url: '/uploads/a.png' });
  });
});
