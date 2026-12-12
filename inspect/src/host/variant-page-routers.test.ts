import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createVariant, writeOverride } from '../../../packages/source-map/src/variants-store';
import { DynamicChoice, SharedChoice } from './variant-choice';
import { pageShape, variantToPage } from './variant-page';

const FIXTURES = fileURLToPath(new URL('../../test/fixtures/', import.meta.url));

const put = (root: string, path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

const build = (deps: string[], files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), 'variant-routers-'));
  put(root, 'package.json', JSON.stringify({ dependencies: Object.fromEntries(deps.map((name) => [name, '*'])) }));
  Object.entries(files).forEach(([path, text]) => put(root, path, text));

  return root;
};

const fromFixture = (name: string) => {
  const root = mkdtempSync(join(tmpdir(), 'variant-routers-'));
  cpSync(join(FIXTURES, name), root, { recursive: true, filter: (path) => !/(^|\/)(node_modules|\.next|\.svelte-kit|\.nuxt)(\/|$)/.test(path) });

  return root;
};

const text = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

async function variantOf(root: string, route: string, files: Record<string, string>) {
  const made = await createVariant(root, { name: 'Variant B', routes: [route] });
  for (const [path, after] of Object.entries(files)) {
    await writeOverride(root, made.id, path, after);
  }

  return made.id;
}

const saved = async (root: string, id: string, route: string, dynamic?: DynamicChoice) => {
  const out = await variantToPage(root, { id, route, shared: SharedChoice.Copy, dynamic });

  return out.ok ? Object.fromEntries(out.changes.map((change) => [change.path, change.after])) : out;
};

const PAGE = '<main><h1>Hello</h1></main>\n';

describe('where each framework puts the new page', () => {
  it.each([
    ['SvelteKit', ['@sveltejs/kit'], 'src/routes/pricing/+page.svelte', '/pricing', 'src/routes/pricing-b/+page.svelte'],
    ['SvelteKit group', ['@sveltejs/kit'], 'src/routes/(site)/pricing/+page.svelte', '/pricing', 'src/routes/(site)/pricing-b/+page.svelte'],
    ['Astro', ['astro'], 'src/pages/pricing.astro', '/pricing', 'src/pages/pricing-b.astro'],
    ['Next.js app router', ['next'], 'app/pricing/page.tsx', '/pricing', 'app/pricing-b/page.tsx'],
    ['Next.js app router with src', ['next'], 'src/app/pricing/page.jsx', '/pricing', 'src/app/pricing-b/page.jsx'],
    ['Next.js app router group', ['next'], 'app/(marketing)/pricing/page.tsx', '/pricing', 'app/(marketing)/pricing-b/page.tsx'],
    ['Next.js pages router', ['next'], 'pages/pricing.tsx', '/pricing', 'pages/pricing-b.tsx'],
    ['Next.js pages router index', ['next'], 'src/pages/index.js', '/', 'src/pages/home-b.js'],
    ['Nuxt', ['nuxt'], 'pages/pricing.vue', '/pricing', 'pages/pricing-b.vue'],
    ['Nuxt 4 app folder', ['nuxt'], 'app/pages/index.vue', '/', 'app/pages/home-b.vue'],
    ['Gatsby', ['gatsby'], 'src/pages/pricing.js', '/pricing', 'src/pages/pricing-b.js'],
    ['Remix file routes', ['@remix-run/dev'], 'app/routes/pricing.tsx', '/pricing', 'app/routes/pricing-b.tsx'],
    ['Remix index route', ['@react-router/dev'], 'app/routes/_index.tsx', '/', 'app/routes/home-b.tsx']
  ])('%s', async (_name, deps, source, route, target) => {
    const root = build(deps, { [source]: PAGE });
    const id = await variantOf(root, route, { [source]: '<main><h1>Changed</h1></main>\n' });

    const out = await saved(root, id, route === '/' ? 'home-b' : 'pricing-b');

    expect(out).toEqual({ [target]: '<main><h1>Changed</h1></main>\n' });
    expect(text(root, source)).toBe(PAGE);
  });

  it('copies the Next.js layout, loading and error files that sit beside the page', async () => {
    const root = build(['next'], { 'app/layout.tsx': 'root', 'app/pricing/page.tsx': PAGE, 'app/pricing/layout.tsx': 'nested', 'app/pricing/loading.tsx': 'wait' });
    const id = await variantOf(root, '/pricing', { 'app/pricing/page.tsx': 'v' });

    expect(await saved(root, id, 'pricing-b')).toEqual({ 'app/pricing-b/page.tsx': 'v', 'app/pricing-b/layout.tsx': 'nested', 'app/pricing-b/loading.tsx': 'wait' });
  });

  it('does not copy the root Next.js layout into the new page', async () => {
    const root = build(['next'], { 'app/layout.tsx': 'root', 'app/page.tsx': PAGE });
    const id = await variantOf(root, '/', { 'app/page.tsx': 'v' });

    expect(await saved(root, id, 'home-b')).toEqual({ 'app/home-b/page.tsx': 'v' });
  });

  it('does not nest a copied layout inside the folder it came from', async () => {
    const root = build(['next'], { 'app/pricing/page.tsx': PAGE, 'app/pricing/layout.tsx': 'nested' });
    const id = await variantOf(root, '/pricing', { 'app/pricing/page.tsx': 'v' });

    expect(await saved(root, id, 'pricing/b')).toEqual({ 'app/pricing/b/page.tsx': 'v' });
  });

  it('refuses a route that exists in any of the framework conventions', async () => {
    const root = build(['next'], { 'app/pricing/page.tsx': PAGE, 'pages/about.tsx': PAGE });
    const id = await variantOf(root, '/pricing', { 'app/pricing/page.tsx': 'v' });

    expect(await saved(root, id, 'about')).toEqual({ ok: false, reason: '/about already exists' });
  });

  it('refuses a framework with no page routing it can write', async () => {
    const root = build(['@angular/core'], { 'src/app/app.routes.ts': 'export const routes = [];' });
    const id = await variantOf(root, '/', { 'src/app/app.routes.ts': 'x' });

    expect(await saved(root, id, 'home-b')).toMatchObject({ ok: false, reason: expect.stringContaining('works in') });
  });
});

describe('dynamic routes', () => {
  it.each([
    ['SvelteKit', ['@sveltejs/kit'], 'src/routes/blog/[slug]/+page.svelte', 'src/routes/blog-b/[slug]/+page.svelte'],
    ['SvelteKit rest', ['@sveltejs/kit'], 'src/routes/blog/[...slug]/+page.svelte', 'src/routes/blog-b/[...slug]/+page.svelte'],
    ['Astro', ['astro'], 'src/pages/blog/[slug].astro', 'src/pages/blog-b/[slug].astro'],
    ['Next.js app router', ['next'], 'app/blog/[slug]/page.tsx', 'app/blog-b/[slug]/page.tsx'],
    ['Next.js app router optional rest', ['next'], 'app/blog/[[...slug]]/page.tsx', 'app/blog-b/[[...slug]]/page.tsx'],
    ['Next.js pages router', ['next'], 'pages/blog/[slug].tsx', 'pages/blog-b/[slug].tsx'],
    ['Nuxt', ['nuxt'], 'pages/blog/[slug].vue', 'pages/blog-b/[slug].vue'],
    ['Nuxt optional', ['nuxt'], 'pages/blog/[[slug]].vue', 'pages/blog-b/[[slug]].vue'],
    ['Gatsby', ['gatsby'], 'src/pages/blog/[slug].js', 'src/pages/blog-b/[slug].js'],
    ['Remix', ['@remix-run/dev'], 'app/routes/blog.$slug.tsx', 'app/routes/blog-b.$slug.tsx'],
    ['Remix splat', ['@remix-run/dev'], 'app/routes/blog.$.tsx', 'app/routes/blog-b.$.tsx'],
    ['Remix optional', ['@remix-run/dev'], 'app/routes/blog.($slug).tsx', 'app/routes/blog-b.($slug).tsx']
  ])('%s keeps the dynamic part in a new route', async (_name, deps, source, target) => {
    const root = build(deps, { [source]: PAGE });
    const id = await variantOf(root, '/blog/primo-post', { [source]: 'v' });
    const typed = /\[\[\.\.\.slug\]\]/.test(source) ? 'blog-b/[[...slug]]' : /\[\.\.\.slug\]/.test(source) ? 'blog-b/[...slug]' : /\$\.tsx/.test(source) ? 'blog-b/[...splat]' : /\[\[slug\]\]|\(\$slug\)/.test(source) ? 'blog-b/[[slug]]' : 'blog-b/[slug]';

    const out = await saved(root, id, typed, DynamicChoice.Route);

    expect(out).toEqual({ [target]: 'v' });
  });

  it('refuses a dynamic route that drops or renames the params', async () => {
    const root = build(['@sveltejs/kit'], { 'src/routes/blog/[slug]/+page.svelte': PAGE });
    const id = await variantOf(root, '/blog/primo-post', { 'src/routes/blog/[slug]/+page.svelte': 'v' });

    expect(await saved(root, id, 'blog-b', DynamicChoice.Route)).toMatchObject({ ok: false, reason: expect.stringContaining('[slug]') });
    expect(await saved(root, id, 'blog-b/[id]', DynamicChoice.Route)).toMatchObject({ ok: false });
  });

  it('copies the SvelteKit loaders with the dynamic route', async () => {
    const root = build(['@sveltejs/kit'], { 'src/routes/blog/[slug]/+page.svelte': PAGE, 'src/routes/blog/[slug]/+page.server.ts': 'export const load = ({ params }) => ({ slug: params.slug });\n' });
    const id = await variantOf(root, '/blog/primo-post', { 'src/routes/blog/[slug]/+page.svelte': 'v' });

    expect(await saved(root, id, 'blog-b/[slug]')).toEqual({ 'src/routes/blog-b/[slug]/+page.svelte': 'v', 'src/routes/blog-b/[slug]/+page.server.ts': 'export const load = ({ params }) => ({ slug: params.slug });\n' });
  });

  it('writes a static page for the current value and inlines the params', async () => {
    const page = '<script>\nimport { page } from "$app/state";\n</script>\n<h1>{page.params.slug}</h1>\n';
    const load = 'export const load = ({ params }) => ({ title: params.slug });\n';
    const root = build(['@sveltejs/kit'], { 'src/routes/blog/[slug]/+page.svelte': page, 'src/routes/blog/[slug]/+page.ts': load });
    const id = await variantOf(root, '/blog/primo-post', { 'src/routes/blog/[slug]/+page.svelte': page.replace('<h1>', '<h2>').replace('</h1>', '</h2>') });

    const out = await saved(root, id, 'blog/primo-post-b', DynamicChoice.Value);

    expect(out).toEqual({
      'src/routes/blog/primo-post-b/+page.svelte': '<script>\nimport { page } from "$app/state";\n</script>\n<h2>{\'primo-post\'}</h2>\n',
      'src/routes/blog/primo-post-b/+page.ts': "export const load = ({ params }) => ({ title: 'primo-post' });\n"
    });
  });

  it('inlines the Next.js params into the new page', async () => {
    const page = 'export default async function Page({ params }: { params: Promise<{ slug: string }> }) {\n  const { slug } = await params;\n  return <h1>{slug}</h1>;\n}\n';
    const root = build(['next'], { 'app/blog/[slug]/page.tsx': page });
    const id = await variantOf(root, '/blog/primo-post', { 'app/blog/[slug]/page.tsx': page });

    expect(await saved(root, id, 'blog/primo-post-b', DynamicChoice.Value)).toEqual({ 'app/blog/primo-post-b/page.tsx': page.replace('const { slug } = await params;', "const slug = 'primo-post';") });
  });

  it('offers only the dynamic route when the page cannot be inlined safely', async () => {
    const page = 'export default function Page({ params }) { return <Posts of={params} />; }\n';
    const root = build(['next'], { 'app/blog/[slug]/page.tsx': page });
    const id = await variantOf(root, '/blog/primo-post', { 'app/blog/[slug]/page.tsx': page });

    expect(await saved(root, id, 'blog/primo-post-b', DynamicChoice.Value)).toMatchObject({ ok: false, reason: expect.stringContaining('dynamic route') });
  });

  it('describes the page shape for the dialog', async () => {
    const page = 'export default function Page({ params }) { return <h1>{params.slug}</h1>; }\n';
    const root = build(['next'], { 'app/blog/[slug]/page.tsx': page, 'app/about/page.tsx': PAGE });
    const dynamic = await variantOf(root, '/blog/primo-post', {});
    const fixed = await createVariant(root, { name: 'Other', routes: ['/about'] });
    const manifests = (await import('../../../packages/source-map/src/variants-store')).listVariants;

    const shapes = await Promise.all((await manifests(root)).map(async (m) => [m.id, await pageShape(root, m)] as const));

    expect(Object.fromEntries(shapes)).toEqual({
      [dynamic]: { files: ['app/blog/[slug]/page.tsx'], pattern: '/blog/[slug]', params: ['slug'], value: true },
      [fixed.id]: { files: ['app/about/page.tsx'], pattern: '/about', params: [], value: false }
    });
  });

  it('only offers a static page for plain params', async () => {
    const root = build(['@sveltejs/kit'], { 'src/routes/docs/[...rest]/+page.svelte': PAGE });
    const id = await variantOf(root, '/docs/a/b', { 'src/routes/docs/[...rest]/+page.svelte': 'v' });

    expect(await saved(root, id, 'docs/a/b-b', DynamicChoice.Value)).toMatchObject({ ok: false, reason: expect.stringContaining('plain params') });
  });
});

describe('routes declared in a router config', () => {
  it('adds a route to the React Router framework config and copies the route module', async () => {
    const root = fromFixture('react-router-css');
    const id = await variantOf(root, '/', { 'app/routes/home.tsx': text(root, 'app/routes/home.tsx').replace('Plan your launch', 'Plan it') });

    const out = await saved(root, id, 'home-b');

    expect(out).toEqual({
      'app/routes/home-b.tsx': expect.stringContaining('Plan it in an afternoon'),
      'app/routes.ts': `import { index, route, type RouteConfig } from '@react-router/dev/routes';\n\nexport default [index('routes/home.tsx'), route('home-b', 'routes/home-b.tsx')] satisfies RouteConfig;\n`
    });
    expect(text(root, 'app/routes.ts')).not.toContain('home-b');
  });

  it('adds an entry to createBrowserRouter next to the page it copies', async () => {
    const router = `import { createBrowserRouter } from 'react-router-dom';\nimport Home from './pages/Home';\nimport About from './pages/About';\n\nexport const router = createBrowserRouter([\n  { path: '/', element: <Home /> },\n  { path: '/about', element: <About /> }\n]);\n`;
    const root = build(['react', 'react-router-dom'], { 'src/router.tsx': router, 'src/pages/Home.tsx': PAGE, 'src/pages/About.tsx': PAGE });
    const id = await variantOf(root, '/about', { 'src/pages/About.tsx': 'v' });

    const out = await saved(root, id, 'about-b');

    expect(out).toEqual({
      'src/pages/AboutB.tsx': 'v',
      'src/router.tsx': router.replace("import About from './pages/About';\n", "import About from './pages/About';\nimport AboutB from './pages/AboutB';\n").replace("element: <About /> }\n", "element: <About /> },\n  { path: '/about-b', element: <AboutB /> }\n")
    });
  });

  it('adds a JSX route', async () => {
    const app = `import { Routes, Route } from 'react-router-dom';\nimport About from './About';\nexport const App = () => (\n  <Routes>\n    <Route path="/about" element={<About />} />\n  </Routes>\n);\n`;
    const root = build(['react', 'react-router-dom'], { 'src/App.tsx': app, 'src/About.tsx': PAGE });
    const id = await variantOf(root, '/about', { 'src/About.tsx': 'v' });

    const out = await saved(root, id, 'about-b');

    expect(out).toMatchObject({ 'src/AboutB.tsx': 'v', 'src/App.tsx': expect.stringContaining('<Route path="/about-b" element={<AboutB />} />') });
  });

  it('adds a vue-router entry with a lazy component', async () => {
    const routes = `import { createRouter, createWebHistory } from 'vue-router';\n\nexport default createRouter({\n  history: createWebHistory(),\n  routes: [\n    { path: '/pricing', name: 'pricing', component: () => import('../views/Pricing.vue') }\n  ]\n});\n`;
    const root = build(['vue', 'vue-router'], { 'src/router/index.ts': routes, 'src/views/Pricing.vue': '<template><main /></template>\n' });
    const id = await variantOf(root, '/pricing', { 'src/views/Pricing.vue': '<template><main>v</main></template>\n' });

    const out = await saved(root, id, 'pricing-b');

    expect(out).toMatchObject({ 'src/views/PricingB.vue': '<template><main>v</main></template>\n' });
    expect((out as Record<string, string>)['src/router/index.ts']).toContain(`{ path: '/pricing-b', component: () => import('../views/PricingB.vue') }`);
  });

  it('adds a dynamic route with the config syntax for params', async () => {
    const routes = `import Post from './Post';\nexport const routes = [\n  { path: '/blog/:slug', element: <Post /> }\n];\nimport { createBrowserRouter } from 'react-router-dom';\n`;
    const root = build(['react', 'react-router-dom'], { 'src/routes.tsx': routes, 'src/Post.tsx': PAGE });
    const id = await variantOf(root, '/blog/primo-post', { 'src/Post.tsx': 'v' });

    const out = await saved(root, id, 'blog-b/[slug]', DynamicChoice.Route);

    expect((out as Record<string, string>)['src/routes.tsx']).toContain(`{ path: '/blog-b/:slug', element: <BlogB /> }`);
  });

  it('puts a copy of a nested route under the same parent', async () => {
    const routes = `import Layout from './Layout';\nimport Team from './Team';\nexport const routes = [\n  { path: '/company', element: <Layout />, children: [\n    { path: 'team', element: <Team /> }\n  ] }\n];\n`;
    const root = build(['react', 'react-router-dom'], { 'src/routes.tsx': routes, 'src/Team.tsx': PAGE, 'src/Layout.tsx': PAGE });
    const id = await variantOf(root, '/company/team', { 'src/Team.tsx': 'v' });

    expect(((await saved(root, id, 'company/team-b')) as Record<string, string>)['src/routes.tsx']).toContain(`{ path: 'team-b', element: <CompanyTeamB /> }`);
    expect(await saved(root, id, 'elsewhere')).toMatchObject({ ok: false, reason: expect.stringContaining('/company') });
  });

  it('refuses without writing anything when the router config does not parse', async () => {
    const root = build(['react', 'react-router-dom'], { 'src/router.tsx': 'export const routes = [{ path: "/about", element: <About /> ', 'src/About.tsx': PAGE });
    const id = await variantOf(root, '/about', { 'src/About.tsx': 'v' });

    expect(await saved(root, id, 'about-b')).toMatchObject({ ok: false, reason: expect.stringContaining('does not parse') });
  });

  it('refuses a route the config already declares', async () => {
    const root = fromFixture('react-router-css');
    const id = await variantOf(root, '/', { 'app/routes/home.tsx': 'v' });

    expect(await saved(root, id, '/')).toMatchObject({ ok: false });
  });

  it('copies a changed shared component for the new page', async () => {
    const root = fromFixture('react-router-css');
    put(root, 'app/Hero.tsx', 'export const Hero = () => <h1>hi</h1>;\n');
    put(root, 'app/routes/home.tsx', `import { Hero } from '../Hero';\nexport default function Home() {\n  return <Hero />;\n}\n`);
    const id = await variantOf(root, '/', { 'app/Hero.tsx': 'export const Hero = () => <h1>b</h1>;\n' });

    const out = await saved(root, id, 'home-b');

    expect(out).toMatchObject({ 'app/HeroVariantB.tsx': 'export const Hero = () => <h1>b</h1>;\n', 'app/routes/home-b.tsx': expect.stringContaining('../HeroVariantB') });
  });
});
