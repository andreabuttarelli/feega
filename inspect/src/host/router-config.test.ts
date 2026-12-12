import { describe, expect, it } from 'vitest';
import { identifierFor, readRouterConfig } from './router-config';

const read = (text: string) => readRouterConfig(text)!;

const entryAt = (text: string, abs: string) => read(text).entries.find((entry) => entry.abs === abs && entry.ref)!;

const added = (text: string, abs: string, own: string, spec: string) => {
  const config = read(text);

  return config.add(config.entries.find((entry) => entry.abs === abs && entry.ref)!, { own, spec });
};

describe('reading a router config', () => {
  it('returns null for text that does not parse', () => {
    expect(readRouterConfig('const routes = [{ path: ')).toBeNull();
  });

  it('finds data router objects with their imported component', () => {
    const text = `import { createBrowserRouter } from 'react-router-dom';\nimport Home from './pages/Home';\nexport const router = createBrowserRouter([{ path: '/', element: <Home /> }]);\n`;

    expect(entryAt(text, '/')).toMatchObject({ own: '/', ref: { spec: './pages/Home', local: 'Home', imported: 'default' } });
  });

  it('joins nested paths and keeps the parent of each entry', () => {
    const text = `import Blog from './Blog';\nimport Post from './Post';\nconst routes = [{ path: '/blog', element: <Blog />, children: [{ path: ':slug', element: <Post /> }] }];\n`;

    expect(entryAt(text, '/blog/:slug')).toMatchObject({ own: ':slug', parent: '/blog' });
  });

  it('finds JSX routes', () => {
    const text = `import { Routes, Route } from 'react-router-dom';\nimport About from './About';\nexport const App = () => (<Routes><Route path="/about" element={<About />} /></Routes>);\n`;

    expect(entryAt(text, '/about').ref).toMatchObject({ spec: './About', local: 'About' });
  });

  it('finds vue-router entries that import the component lazily', () => {
    const text = `import { createRouter } from 'vue-router';\nexport default createRouter({ routes: [{ path: '/pricing', component: () => import('./views/Pricing.vue') }] });\n`;

    expect(entryAt(text, '/pricing').ref).toEqual({ spec: './views/Pricing.vue', local: null, imported: null, fromDir: false });
  });

  it('finds React Router framework route calls with files relative to the config', () => {
    const text = `import { index, route, type RouteConfig } from '@react-router/dev/routes';\nexport default [index('routes/home.tsx'), route('about', 'routes/about.tsx')] satisfies RouteConfig;\n`;

    expect(entryAt(text, '/').ref).toMatchObject({ spec: 'routes/home.tsx', fromDir: true });
    expect(entryAt(text, '/about').ref).toMatchObject({ spec: 'routes/about.tsx', fromDir: true });
  });

  it('ignores objects that only look like routes', () => {
    const text = `export const redirects = [{ path: '/old', redirect: '/new' }];\nexport const meta = { path: '/tmp/file' };\n`;

    expect(read(text).entries).toEqual([]);
  });
});

describe('adding a sibling route', () => {
  it('copies an object entry after its sibling and imports the new component', () => {
    const text = `import { createBrowserRouter } from 'react-router-dom';\nimport Home from './pages/Home';\nimport About from './pages/About';\n\nexport const router = createBrowserRouter([\n  { path: '/', element: <Home /> },\n  { path: '/about', element: <About /> }\n]);\n`;

    const out = added(text, '/about', '/about-b', './pages/AboutB');

    expect(out).toBe(`import { createBrowserRouter } from 'react-router-dom';\nimport Home from './pages/Home';\nimport About from './pages/About';\nimport AboutB from './pages/AboutB';\n\nexport const router = createBrowserRouter([\n  { path: '/', element: <Home /> },\n  { path: '/about', element: <About /> },\n  { path: '/about-b', element: <AboutB /> }\n]);\n`);
  });

  it('puts the copy before the next sibling when a trailing comma follows', () => {
    const text = `import Home from './Home';\nimport About from './About';\nconst routes = [\n  { path: '/', element: <Home /> },\n  { path: '/about', element: <About /> },\n];\n`;

    expect(added(text, '/', '/home-b', './HomeB')).toContain(`{ path: '/', element: <Home /> },\n  { path: '/home-b', element: <HomeB /> },\n  { path: '/about'`);
  });

  it('keeps loaders and drops ids, names and children', () => {
    const text = `import Blog from './Blog';\nimport { blogLoader } from './loaders';\nconst routes = [\n  {\n    path: '/blog',\n    id: 'blog',\n    Component: Blog,\n    loader: blogLoader,\n    children: [{ path: 'x', Component: Blog }]\n  }\n];\n`;

    const out = added(text, '/blog', '/blog-b', './BlogB')!;

    expect(out).toContain(`  },\n  {\n    path: '/blog-b',\n    Component: BlogB,\n    loader: blogLoader\n  }\n];`);
    expect(out).toContain(`import BlogB from './BlogB';`);
    expect(out).not.toMatch(/blog-b[\s\S]*id: 'blog'/);
  });

  it('copies a named import under an alias so the copied file keeps its export', () => {
    const text = `import { Pricing } from './Pricing';\nconst routes = [{ path: '/pricing', element: <Pricing /> }];\n`;

    const out = added(text, '/pricing', '/pricing-b', './PricingB')!;

    expect(out).toContain(`import { Pricing as PricingB } from './PricingB';`);
    expect(out).toContain(`{ path: '/pricing-b', element: <PricingB /> }`);
  });

  it('copies a vue-router entry with a lazy import and drops its name', () => {
    const text = `export const routes = [\n  { path: '/pricing', name: 'pricing', component: () => import('./views/Pricing.vue'), meta: { title: 'Pricing' } }\n];\n`;

    expect(added(text, '/pricing', '/pricing-b', './views/PricingB.vue')).toContain(`{ path: '/pricing-b', component: () => import('./views/PricingB.vue'), meta: { title: 'Pricing' } }`);
  });

  it('adds a JSX route next to its sibling', () => {
    const text = `import { Routes, Route } from 'react-router-dom';\nimport About from './About';\nexport const App = () => (\n  <Routes>\n    <Route path="/about" element={<About />} />\n  </Routes>\n);\n`;

    const out = added(text, '/about', '/about-b', './AboutB')!;

    expect(out).toContain(`    <Route path="/about" element={<About />} />\n    <Route path="/about-b" element={<AboutB />} />\n  </Routes>`);
    expect(out).toContain(`import AboutB from './AboutB';`);
  });

  it('adds a React Router framework route call', () => {
    const text = `import { index, route } from '@react-router/dev/routes';\nexport default [\n  index('routes/home.tsx'),\n  route('about', 'routes/about.tsx')\n];\n`;

    expect(added(text, '/', 'home-b', 'routes/home-b.tsx')).toContain(`  index('routes/home.tsx'),\n  route('home-b', 'routes/home-b.tsx'),\n  route('about', 'routes/about.tsx')`);
  });

  it('adds after the last entry that has no trailing comma', () => {
    const text = `import { index, route } from '@react-router/dev/routes';\nexport default [index('routes/home.tsx')];\n`;

    expect(added(text, '/', 'home-b', 'routes/home-b.tsx')).toContain(`[index('routes/home.tsx'), route('home-b', 'routes/home-b.tsx')]`);
  });

  it('picks a name that is not already taken', () => {
    const text = `import Home from './Home';\nconst HomeB = 1;\nconst routes = [{ path: '/', element: <Home /> }];\n`;

    expect(added(text, '/', '/home-b', './HomeB')).toContain(`element: <HomeB2 />`);
  });

  it('names the identifier after the file', () => {
    expect(identifierFor('./pages/home-b.tsx', new Set())).toBe('HomeB');
    expect(identifierFor('./pages/HomeB', new Set(['HomeB']))).toBe('HomeB2');
  });
});
