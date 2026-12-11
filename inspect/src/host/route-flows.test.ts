import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listRoutes } from './project-routes';

function project(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'feega-flows-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

const routeOf = async (root: string, route: string) => (await listRoutes(root)).find((page) => page.route === route);

describe('the links a page carries', () => {
  it('lists the paths the page file links to', async () => {
    const root = project({
      'src/routes/+page.svelte': '<a href="/pricing">Pricing</a><a href="/about?x=1">About</a><a href="https://x.com/y">out</a>',
      'src/routes/pricing/+page.svelte': '',
      'src/routes/about/+page.svelte': ''
    });

    expect((await routeOf(root, '/'))?.links).toEqual(['/pricing', '/about']);
  });

  it('reads the page script next to it', async () => {
    const root = project({ 'src/routes/+page.svelte': '', 'src/routes/+page.ts': "export const load = () => goto('/login');", 'src/routes/login/+page.svelte': '' });

    expect((await routeOf(root, '/'))?.links).toEqual(['/login']);
  });

  it('names the file each page comes from', async () => {
    const root = project({ 'app/team/page.tsx': '<Link href="/">Home</Link>', 'app/page.tsx': '' });

    expect(await routeOf(root, '/team')).toMatchObject({ file: 'app/team/page.tsx', links: ['/'] });
  });

  it('carries no links for a page that links nowhere', async () => {
    const root = project({ 'pages/index.tsx': '<p>hi</p>' });

    expect((await routeOf(root, '/'))?.links).toBeUndefined();
  });
});
