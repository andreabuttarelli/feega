import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentPaths } from './route-content';
import { listRoutes } from './project-routes';

describe('contentPaths', () => {
  it('turns markdown files in a folder named like the route into slugs', () => {
    expect(contentPaths('/blog/[slug]', ['src/content/blog/hello.md', 'src/content/blog/world.mdx'])).toEqual(['/blog/hello', '/blog/world']);
  });

  it('matches plural folders', () => {
    expect(contentPaths('/post/[id]', ['content/posts/a.md'])).toEqual(['/post/a']);
  });

  it('keeps nested paths for catch-all routes and drops index', () => {
    expect(contentPaths('/docs/[...path]', ['content/docs/editing/index.mdx', 'content/docs/intro.md'])).toEqual(['/docs/editing', '/docs/intro']);
  });

  it('ignores nested files for a single param', () => {
    expect(contentPaths('/blog/[slug]', ['content/blog/a/b.md'])).toEqual([]);
  });

  it('finds nothing when no folder matches', () => {
    expect(contentPaths('/blog/[slug]', ['content/other/a.md'])).toEqual([]);
  });
});

describe('listRoutes content fallback', () => {
  it('gives a dynamic route without entries an example from content files', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-content-'));
    const files = { 'src/routes/blog/[slug]/+page.svelte': '', 'content/blog/first-post.md': '# hi' };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    }

    expect((await listRoutes(root)).find((r) => r.route === '/blog/[slug]')?.sourced).toEqual(['/blog/first-post']);
  });
});
