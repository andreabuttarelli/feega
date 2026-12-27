import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Router } from './page-route';
import { listRoutes, listRoutesFast, routesOf } from './project-routes';

describe('routesOf', () => {
  it('lists the page of every file, home first then alphabetical', () => {
    expect(routesOf(['src/routes/pricing/+page.svelte', 'src/routes/+page.svelte', 'src/routes/about/+page.svelte'])).toEqual([
      { route: '/', dynamic: false },
      { route: '/about', dynamic: false },
      { route: '/pricing', dynamic: false }
    ]);
  });

  it('keeps dynamic routes, marked', () => {
    expect(routesOf(['src/routes/blog/[slug]/+page.svelte', 'app/[...all]/page.tsx'])).toEqual([
      { route: '/[...all]', dynamic: true },
      { route: '/blog/[slug]', dynamic: true }
    ]);
  });

  it('skips components, private files and API routes', () => {
    expect(routesOf(['src/lib/Hero.svelte', 'pages/_app.tsx', 'pages/api/hello.ts', 'src/routes/api/+server.ts'])).toEqual([]);
  });

  it('skips endpoint files named after what they serve', () => {
    expect(routesOf(['src/pages/llms.txt.ts', 'src/pages/rss.xml.ts', 'src/pages/index.astro'])).toEqual([{ route: '/', dynamic: false }]);
  });

  it('lists the documentation pages of a content collection', () => {
    expect(routesOf(['src/content/docs/index.mdx', 'src/content/docs/getting-started/install.md', 'src/content/docs/editing/index.md'])).toEqual([
      { route: '/', dynamic: false },
      { route: '/editing', dynamic: false },
      { route: '/getting-started/install', dynamic: false }
    ]);
  });

  it('lists one route once', () => {
    expect(routesOf(['pages/about.tsx', 'pages/about/index.tsx'])).toEqual([{ route: '/about', dynamic: false }]);
  });

  it('strips route groups', () => {
    expect(routesOf(['app/(shop)/cart/page.tsx'])).toEqual([{ route: '/cart', dynamic: false }]);
  });
});

function project(files: string[]) {
  const root = mkdtempSync(join(tmpdir(), 'feega-routes-'));
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), '');
  }
  return root;
}

describe('listRoutes', () => {
  it('reads the routes of a SvelteKit project from disk', async () => {
    const root = project(['src/routes/+page.svelte', 'src/routes/docs/+page.svelte', 'src/routes/docs/[id]/+page.svelte', 'src/lib/Card.svelte']);

    expect(await listRoutes(root)).toEqual([
      { route: '/', dynamic: false, file: 'src/routes/+page.svelte' },
      { route: '/docs', dynamic: false, file: 'src/routes/docs/+page.svelte' },
      { route: '/docs/[id]', dynamic: true, file: 'src/routes/docs/[id]/+page.svelte' }
    ]);
  });

  it('reads Astro and Next layouts', async () => {
    const root = project(['src/pages/index.astro', 'src/pages/blog/index.astro', 'app/team/page.tsx']);

    expect(await listRoutes(root)).toEqual([
      { route: '/', dynamic: false, file: 'src/pages/index.astro' },
      { route: '/blog', dynamic: false, file: 'src/pages/blog/index.astro' },
      { route: '/team', dynamic: false, file: 'app/team/page.tsx' }
    ]);
  });

  it('reads the documentation pages of a Starlight project', async () => {
    const root = project(['src/pages/llms.txt.ts', 'src/content/docs/index.mdx', 'src/content/docs/editing/text.md']);

    expect((await listRoutes(root)).map((r) => r.route)).toEqual(['/', '/editing/text']);
  });

  it('ignores node_modules', async () => {
    const root = project(['pages/index.tsx', 'node_modules/pkg/pages/index.tsx']);

    expect(await listRoutes(root)).toEqual([{ route: '/', dynamic: false, file: 'pages/index.tsx' }]);
  });

  it('is empty when the project has no file-based routes', async () => {
    expect(await listRoutes(project(['src/main.tsx']))).toEqual([]);
  });
});

const DOCUMENT = '<!doctype html><html><head><title>x</title></head><body><h1>x</h1></body></html>';

function site(pages: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'feega-site-'));
  for (const [file, text] of Object.entries(pages)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

describe('listRoutes in a plain HTML site', () => {
  const addresses = async (pages: Record<string, string>) => (await listRoutes(site(pages))).map((r) => r.route);

  it('lists every document, nested folders included', async () => {
    expect(await addresses({ 'index.html': DOCUMENT, 'about.html': DOCUMENT, 'pricing.html': DOCUMENT, 'blog/index.html': DOCUMENT, 'blog/first.html': DOCUMENT })).toEqual(['/', '/about.html', '/blog', '/blog/first.html', '/pricing.html']);
  });

  it('opens each page on its own file', async () => {
    expect(await listRoutes(site({ 'index.html': DOCUMENT, 'about.html': DOCUMENT }))).toEqual([
      { route: '/', dynamic: false, file: 'index.html' },
      { route: '/about.html', dynamic: false, file: 'about.html' }
    ]);
  });

  it('lists the same pages in the fast listing', async () => {
    expect((await listRoutesFast(site({ 'index.html': DOCUMENT, 'about.html': DOCUMENT }))).map((r) => r.route)).toEqual(['/', '/about.html']);
  });

  it('skips dependencies, build output and hidden folders', async () => {
    expect(await addresses({ 'index.html': DOCUMENT, 'node_modules/pkg/x.html': DOCUMENT, 'dist/index.html': DOCUMENT, 'build/a.html': DOCUMENT, '.cache/a.html': DOCUMENT })).toEqual(['/']);
  });

  it('skips partials that are not whole documents', async () => {
    expect(await addresses({ 'index.html': DOCUMENT, 'partials/header.html': '<header><nav>menu</nav></header>', 'footer.html': '<footer>f</footer>' })).toEqual(['/']);
  });

  it('keeps a document with only a body', async () => {
    expect(await addresses({ 'a.html': '<body><p>a</p></body>' })).toEqual(['/a.html']);
  });

  it('leaves a framework project to its routes', async () => {
    expect(await addresses({ 'src/routes/+page.svelte': '', 'static/legacy.html': DOCUMENT })).toEqual(['/']);
  });
});

describe('routesOf for Expo Router', () => {
  const expo = (files: string[]) => routesOf(files, Router.Expo);

  it('lists index files as their folder and groups as nothing', () => {
    expect(expo(['app/index.tsx', 'app/(tabs)/index.tsx', 'app/(tabs)/projects.tsx', 'app/settings/index.tsx', 'app/(shop)/(sale)/cart.tsx'])).toEqual([
      { route: '/', dynamic: false },
      { route: '/cart', dynamic: false },
      { route: '/projects', dynamic: false },
      { route: '/settings', dynamic: false }
    ]);
  });

  it('keeps parameters and catch-all routes, marked dynamic', () => {
    expect(expo(['app/thread/[id].tsx', 'app/docs/[...rest].tsx'])).toEqual([
      { route: '/docs/[...rest]', dynamic: true },
      { route: '/thread/[id]', dynamic: true }
    ]);
  });

  it('leaves out layouts and every file with a plus sign', () => {
    expect(expo(['app/_layout.tsx', 'app/(tabs)/_layout.tsx', 'app/+not-found.tsx', 'app/+html.tsx', 'app/+native-intent.ts', 'app/hello+api.ts', 'app/about.tsx'])).toEqual([{ route: '/about', dynamic: false }]);
  });

  it('counts a platform file as the route of its universal file', () => {
    expect(expo(['app/about.tsx', 'app/about.web.tsx', 'app/_layout.web.tsx', 'app/index.ios.tsx'])).toEqual([
      { route: '/', dynamic: false },
      { route: '/about', dynamic: false }
    ]);
  });

  it('reads a file named page as the route page, not as Next does', () => {
    expect(expo(['app/page.tsx'])).toEqual([{ route: '/page', dynamic: false }]);
  });

  it('leaves out files that are not code', () => {
    expect(expo(['app/about.tsx', 'app/styles.css'])).toEqual([{ route: '/about', dynamic: false }]);
  });
});

describe('listRoutes in an Expo Router project', () => {
  const expoProject = (files: string[], dependencies: object) => {
    const root = project(files);
    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies }));

    return root;
  };

  it('lists the routes of src/app with the file of each', async () => {
    const root = expoProject(['src/app/_layout.tsx', 'src/app/index.tsx', 'src/app/explore.tsx', 'src/components/Hero.tsx'], { expo: '~58.0.0', 'expo-router': '~58.0.0' });

    expect(await listRoutes(root)).toEqual([
      { route: '/', dynamic: false, file: 'src/app/index.tsx' },
      { route: '/explore', dynamic: false, file: 'src/app/explore.tsx' }
    ]);
  });

  it('reads app when there is no src/app', async () => {
    const root = expoProject(['app/(tabs)/index.tsx', 'app/run/[id].tsx', 'app/_layout.tsx'], { 'expo-router': '~58.0.0' });

    expect(await listRoutes(root)).toEqual([
      { route: '/', dynamic: false, file: 'app/(tabs)/index.tsx' },
      { route: '/run/[id]', dynamic: true, file: 'app/run/[id].tsx' }
    ]);
  });

  it('reads src/app only when both exist, as Expo does', async () => {
    const root = expoProject(['src/app/index.tsx', 'app/other.tsx'], { 'expo-router': '~58.0.0' });

    expect((await listRoutes(root)).map((r) => r.route)).toEqual(['/']);
  });

  it('keeps the Next reading when expo-router is not a dependency', async () => {
    const root = expoProject(['app/team/page.tsx'], { next: '15.0.0' });

    expect((await listRoutes(root)).map((r) => r.route)).toEqual(['/team']);
  });
});
