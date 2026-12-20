import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FnOp } from './fn-spec';
import { globOf, mdFiles, type MdAction } from './markdown-files';
import { BlockSourceKind } from './spec-kit';

const GLOB = 'content/posts/*.md';

const POST = `---
title: Hello world
tags:
  - a
  - b
draft: true
custom_key: "keep me"
---

# Heading

Body   with  odd spacing.

- one
- two
`;

function project() {
  const root = mkdtempSync(join(tmpdir(), 'md-files-'));
  mkdirSync(join(root, 'content/posts'), { recursive: true });
  writeFileSync(join(root, 'content/posts/hello.md'), POST);
  writeFileSync(join(root, 'content/posts/second.md'), '---\ntitle: Second\n---\nText\n');

  return { root, files: mdFiles(root), file: (name: string) => readFileSync(join(root, 'content/posts', name), 'utf8') };
}

const act = (op: FnOp, ...args: unknown[]): MdAction => ({ kind: BlockSourceKind.Markdown, op, glob: GLOB, args });

describe('the glob of a markdown source', () => {
  it.each([
    [GLOB, { dir: 'content/posts', ext: '.md' }],
    ['content/posts/*.mdx', { dir: 'content/posts', ext: '.mdx' }],
    ['posts/*.md', { dir: 'posts', ext: '.md' }]
  ])('reads %s', (glob, expected) => {
    expect(globOf(glob)).toEqual(expected);
  });

  it.each(['../x/*.md', '/abs/*.md', 'C:/x/*.md', 'content/**/*.md', 'content/*/x.md', 'content/posts/*.txt', 'content/posts/x.md', 'content/../../y/*.md', '*.md', ''])('refuses %s', (glob) => {
    expect(globOf(glob)).toBeNull();
  });
});

describe('reading markdown files as rows', () => {
  it('gives the slug, the frontmatter keys and no body unless asked', async () => {
    const { files } = project();

    const rows = await files.read({ kind: BlockSourceKind.Markdown, glob: GLOB });

    expect(rows.map((r) => r.slug)).toEqual(['hello', 'second']);
    expect(rows[0]).toMatchObject({ slug: 'hello', title: 'Hello world', draft: true, tags: 'a, b' });
    expect(rows[0]).not.toHaveProperty('body');
  });

  it('adds the body as a column when asked', async () => {
    const { files } = project();

    const [first] = await files.read({ kind: BlockSourceKind.Markdown, glob: GLOB, body: true });

    expect(first.body).toContain('# Heading');
  });

  it('is empty for a folder that does not exist', async () => {
    const { files } = project();

    expect(await files.read({ kind: BlockSourceKind.Markdown, glob: 'nowhere/*.md' })).toEqual([]);
  });
});

describe('changing markdown files', () => {
  it('updates a frontmatter key and keeps every other key and the body byte for byte', async () => {
    const { files, file } = project();

    await files.run(act(FnOp.Update, { slug: 'hello' }, { title: 'Renamed', draft: false }));

    const after = file('hello.md');
    expect(after).toContain('title: Renamed');
    expect(after).toContain('draft: false');
    expect(after).toContain('custom_key: "keep me"');
    expect(after).toContain('  - a\n  - b');
    expect(after.slice(after.indexOf('# Heading'))).toBe(POST.slice(POST.indexOf('# Heading')));
    expect(after.replace('title: Renamed', 'title: Hello world').replace('draft: false', 'draft: true')).toBe(POST);
  });

  it('removes a key when its value is null', async () => {
    const { files, file } = project();

    await files.run(act(FnOp.Update, { slug: 'hello' }, { draft: null }));

    expect(file('hello.md')).not.toContain('draft');
  });

  it('writes the body when the patch carries it, and nothing else of the file changes', async () => {
    const { files, file } = project();

    await files.run(act(FnOp.Update, { slug: 'second' }, { body: 'New text\n' }));

    expect(file('second.md')).toBe('---\ntitle: Second\n---\nNew text\n');
  });

  it('creates a file named from the slug or the title, with the fields as frontmatter', async () => {
    const { files, file } = project();

    await files.run(act(FnOp.Create, { title: 'My First Post!', draft: true, body: 'Hi\n' }));

    expect(file('my-first-post.md')).toContain('title: My First Post!');
    expect(file('my-first-post.md')).toContain('draft: true');
    expect(file('my-first-post.md')).toContain('Hi');
  });

  it('refuses to create over an existing file', async () => {
    const { files, file } = project();

    await expect(files.run(act(FnOp.Create, { slug: 'hello', title: 'x' }))).rejects.toThrow(/already exists/);
    expect(file('hello.md')).toBe(POST);
  });

  it('removes a file by moving it into .removed beside the others, which git sees as a rename', async () => {
    const { root, files } = project();

    await files.run(act(FnOp.Remove, { slug: 'second' }));

    expect(existsSync(join(root, 'content/posts/second.md'))).toBe(false);
    expect(readdirSync(join(root, 'content/posts/.removed')).some((name) => name.startsWith('second'))).toBe(true);
    expect((await files.read({ kind: BlockSourceKind.Markdown, glob: GLOB })).map((r) => r.slug)).toEqual(['hello']);
  });

  it('refuses a missing file', async () => {
    const { files } = project();

    await expect(files.run(act(FnOp.Update, { slug: 'ghost' }, { title: 'x' }))).rejects.toThrow(/No file/);
  });
});

describe('writes stay inside the declared glob', () => {
  it.each(['../secret', '../../etc/passwd', 'a/b', '..', '.', '/etc/passwd', 'C:\\x', 'hello.md/../../x', '.removed/hello', '', 'hel lo'])('refuses the slug %j for every operation', async (slug) => {
    const { root, files } = project();

    for (const action of [act(FnOp.Update, { slug }, { title: 'x' }), act(FnOp.Remove, { slug }), act(FnOp.Create, { slug, title: 'x' })]) {
      await expect(files.run(action)).rejects.toThrow();
    }
    expect(existsSync(join(root, 'content/secret.md'))).toBe(false);
    expect(readdirSync(join(root, 'content/posts')).sort()).toEqual(['hello.md', 'second.md']);
  });

  it('refuses a file that is a symlink leaving the project', async () => {
    const { root, files } = project();
    const outside = mkdtempSync(join(tmpdir(), 'md-outside-'));
    writeFileSync(join(outside, 'x.md'), '---\ntitle: out\n---\n');
    symlinkSync(join(outside, 'x.md'), join(root, 'content/posts/link.md'));

    await expect(files.run(act(FnOp.Update, { slug: 'link' }, { title: 'pwned' }))).rejects.toThrow(/outside/);
    expect(readFileSync(join(outside, 'x.md'), 'utf8')).toBe('---\ntitle: out\n---\n');
  });

  it('refuses a glob that leaves the project', async () => {
    const { files } = project();

    await expect(files.run({ ...act(FnOp.Create, { title: 'x' }), glob: '../outside/*.md' })).rejects.toThrow(/glob/);
  });

  it('refuses values that are not single values', async () => {
    const { files, file } = project();

    await expect(files.run(act(FnOp.Update, { slug: 'hello' }, { title: { a: 1 } }))).rejects.toThrow();
    expect(file('hello.md')).toBe(POST);
  });
});
