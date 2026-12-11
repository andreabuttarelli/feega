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

  it('names the file and line of each link', async () => {
    const root = project({ 'src/routes/+page.svelte': '<p>hi</p>\n<a href="/about">About</a>', 'src/routes/about/+page.svelte': '' });

    expect((await routeOf(root, '/'))?.refs).toEqual([{ to: '/about', file: 'src/routes/+page.svelte', line: 2, col: 4, kind: 'attribute' }]);
  });

  it('adds the links of the layouts above the page', async () => {
    const root = project({
      'src/routes/+layout.svelte': '<nav><a href="/about">About</a></nav>',
      'src/routes/+page.svelte': '',
      'src/routes/docs/+layout.svelte': '<a href="/docs/start">Start</a>',
      'src/routes/docs/+page.svelte': '',
      'src/routes/docs/start/+page.svelte': '',
      'src/routes/about/+page.svelte': ''
    });

    expect((await routeOf(root, '/docs'))?.refs?.map((ref) => [ref.file, ref.to])).toEqual([
      ['src/routes/+layout.svelte', '/about'],
      ['src/routes/docs/+layout.svelte', '/docs/start']
    ]);
    expect((await routeOf(root, '/'))?.links).toEqual(['/about']);
  });

  it('reads the app router layouts', async () => {
    const root = project({ 'app/layout.tsx': '<Link href="/team">Team</Link>', 'app/page.tsx': '', 'app/team/page.tsx': '' });

    expect((await routeOf(root, '/team'))?.refs?.map((ref) => ref.to)).toEqual(['/team']);
  });

  it('lists the states of a page', async () => {
    const root = project({ 'src/routes/+page.svelte': '{#await load()}..{:then x}{x}{/await}', 'src/routes/+error.svelte': '<h1>Oops</h1>' });

    expect((await routeOf(root, '/'))?.states?.map((state) => state.kind)).toEqual(['loading', 'error', 'not-found']);
  });

  it('lists no states for a plain page', async () => {
    const root = project({ 'src/routes/+page.svelte': '<p>hi</p>' });

    expect((await routeOf(root, '/'))?.states).toBeUndefined();
  });
});
