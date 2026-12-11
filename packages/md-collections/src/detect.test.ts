import { describe, expect, it } from 'vitest';
import { detectCollections } from './detect';
import { FieldType, Tool, type ProjectFiles } from './types';

const filesOf = (tree: Record<string, string>): ProjectFiles => ({
  paths: Object.keys(tree),
  read: async (path) => {
    if (!(path in tree)) {
      throw new Error(`missing ${path}`);
    }

    return tree[path];
  }
});

const post = (title: string, extra = '') => `---\ntitle: ${title}\ndate: 2024-01-02\n${extra}---\n\nText\n`;

describe('Astro content collections', () => {
  const config = `
    import { defineCollection, z } from 'astro:content';
    import { glob } from 'astro/loaders';
    const blog = defineCollection({
      loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/blog' }),
      schema: z.object({ title: z.string(), pubDate: z.coerce.date(), draft: z.boolean().default(false) })
    });
    const authors = defineCollection({ type: 'data', schema: z.object({ name: z.string() }) });
    export const collections = { blog, authors };
  `;

  it('reads a glob loader and its zod schema', async () => {
    const found = await detectCollections(filesOf({ 'src/content.config.ts': config, 'src/content/blog/a.md': post('A'), 'src/pages/blog/[...slug].astro': '' }));

    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ name: 'blog', tool: Tool.Astro, dir: 'src/content/blog', schema: true, route: '/blog/{slug}' });
    expect(found[0].fields.map((f) => [f.key, f.type])).toEqual([['title', FieldType.Text], ['pubDate', FieldType.Date], ['draft', FieldType.Boolean]]);
  });

  it('reads the legacy content folder config', async () => {
    const legacy = `const docs = defineCollection({ type: 'content', schema: z.object({ title: z.string() }) }); export const collections = { docs };`;
    const found = await detectCollections(filesOf({ 'src/content/config.ts': legacy, 'src/content/docs/x.mdx': post('X') }));

    expect(found[0]).toMatchObject({ name: 'docs', tool: Tool.Astro, dir: 'src/content/docs' });
  });

  it('works in a monorepo app folder', async () => {
    const found = await detectCollections(filesOf({ 'apps/web/src/content.config.ts': config, 'apps/web/src/content/blog/a.md': post('A') }));

    expect(found[0].dir).toBe('apps/web/src/content/blog');
  });
});

describe('Contentlayer', () => {
  it('reads document types', async () => {
    const config = `export const Post = defineDocumentType(() => ({ name: 'Post', filePathPattern: 'posts/**/*.mdx', contentType: 'mdx', fields: { title: { type: 'string', required: true }, date: { type: 'date' } } }));
      export default makeSource({ contentDirPath: 'content', documentTypes: [Post] });`;
    const found = await detectCollections(filesOf({ 'contentlayer.config.ts': config, 'content/posts/a.mdx': post('A') }));

    expect(found[0]).toMatchObject({ name: 'Post', tool: Tool.Contentlayer, dir: 'content/posts' });
    expect(found[0].fields.map((f) => f.key)).toEqual(['title', 'date']);
  });
});

describe('Velite', () => {
  it('reads collections and the content root', async () => {
    const config = `export default defineConfig({ root: 'content', collections: { posts: { name: 'Post', pattern: 'posts/**/*.md', schema: s.object({ title: s.string(), date: s.isodate(), body: s.mdx() }) } } })`;
    const found = await detectCollections(filesOf({ 'velite.config.ts': config, 'content/posts/a.md': post('A') }));

    expect(found[0]).toMatchObject({ name: 'posts', tool: Tool.Velite, dir: 'content/posts' });
    expect(found[0].fields.map((f) => f.key)).toEqual(['title', 'date']);
  });
});

describe('Nuxt Content', () => {
  it('takes each folder of content/ as a collection', async () => {
    const found = await detectCollections(
      filesOf({ 'package.json': '{"dependencies":{"@nuxt/content":"^2"}}', 'content/blog/a.md': post('A'), 'content/blog/b.md': post('B'), 'content/docs/x.md': post('X'), 'pages/blog/[...slug].vue': '' })
    );

    expect(found.map((c) => [c.name, c.tool, c.dir])).toEqual([['blog', Tool.Nuxt, 'content/blog'], ['docs', Tool.Nuxt, 'content/docs']]);
    expect(found[0].fields.map((f) => f.key)).toEqual(['title', 'date']);
    expect(found[0].route).toBe('/blog/{slug}');
  });

  it('reads the v3 content.config schema', async () => {
    const config = `export default defineContentConfig({ collections: { blog: defineCollection({ type: 'page', source: 'blog/**', schema: z.object({ title: z.string(), draft: z.boolean() }) }) } })`;
    const found = await detectCollections(filesOf({ 'package.json': '{"dependencies":{"@nuxt/content":"^3"}}', 'content.config.ts': config, 'content/blog/a.md': post('A') }));

    expect(found[0]).toMatchObject({ name: 'blog', schema: true });
    expect(found[0].fields.map((f) => f.key)).toEqual(['title', 'draft']);
  });
});

describe('plain folders of markdown', () => {
  it('finds posts/ and blog/ with front matter, fields from the files', async () => {
    const found = await detectCollections(filesOf({ 'posts/a.md': post('A', 'draft: true\n'), 'posts/b.md': post('B'), 'blog/c.mdx': post('C'), 'README.md': '# readme', 'docs/guide.md': '# no front matter' }));

    expect(found.map((c) => [c.name, c.tool, c.dir])).toEqual([['blog', Tool.Plain, 'blog'], ['posts', Tool.Plain, 'posts']]);
    expect(found[1].fields.map((f) => f.key)).toEqual(['title', 'date', 'draft']);
  });

  it('reads mdsvex routes where each post is a +page.md', async () => {
    const found = await detectCollections(filesOf({ 'src/routes/blog/one/+page.md': post('One'), 'src/routes/blog/two/+page.md': post('Two') }));

    expect(found[0]).toMatchObject({ name: 'blog', dir: 'src/routes/blog', route: '/blog/{slug}' });
  });

  it('skips node_modules and a lone folder with no known name', async () => {
    const found = await detectCollections(filesOf({ 'node_modules/x/posts/a.md': post('A'), 'random/a.md': post('A') }));

    expect(found).toEqual([]);
  });
});

describe('one rule per folder', () => {
  it('lets a tool claim a folder before the plain rule', async () => {
    const config = `const blog = defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/content/blog' }), schema: z.object({ title: z.string() }) }); export const collections = { blog };`;
    const found = await detectCollections(filesOf({ 'src/content.config.ts': config, 'src/content/blog/a.md': post('A'), 'src/content/blog/b.md': post('B') }));

    expect(found.map((c) => c.tool)).toEqual([Tool.Astro]);
  });
});

describe('one collection per name across locales', () => {
  const tree = {
    'src/content/wiki/en/cultura/a.md': post('A'),
    'src/content/wiki/en/cultura/b.md': post('B'),
    'src/content/wiki/it/cultura/a.md': post('A'),
    'src/content/wiki/it/cultura/b.md': post('B'),
    'src/content/wiki/it/cultura/c.md': post('C'),
    'src/content/wiki/en/persone/x.md': post('X'),
    'src/content/wiki/en/persone/y.md': post('Y'),
    'src/content/wiki/it/persone/x.md': post('X'),
    'src/content/wiki/it/persone/y.md': post('Y')
  };

  it('lists each name once with its locales', async () => {
    const found = await detectCollections(filesOf(tree));

    expect(found.map((c) => c.name)).toEqual(['cultura', 'persone']);
    expect(found[0].locales).toEqual([{ code: 'en', dir: 'src/content/wiki/en/cultura' }, { code: 'it', dir: 'src/content/wiki/it/cultura' }]);
    expect(found[0].dir).toBe('src/content/wiki/en/cultura');
    expect(found[0].id).toBe('src/content/wiki/en/cultura');
  });

  it('leaves a collection that is not localized without locales', async () => {
    const found = await detectCollections(filesOf({ 'posts/a.md': post('A'), 'posts/b.md': post('B') }));

    expect(found[0].locales).toEqual([]);
  });

  it('does not merge folders named like a locale when nothing repeats', async () => {
    const found = await detectCollections(filesOf({ 'docs/en/a.md': post('A'), 'docs/en/b.md': post('B') }));

    expect(found.every((c) => c.locales.length === 0)).toBe(true);
  });
});
