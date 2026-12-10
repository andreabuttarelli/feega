import { describe, expect, it } from 'vitest';
import { Framework, Origin, SeoKey, seoEdits, seoOf, type Seo } from './index';

const PKG = (dep: string) => ({ path: 'package.json', text: JSON.stringify({ dependencies: { [dep]: '1.0.0' } }) });
const fieldOf = (seo: Seo | null, key: SeoKey) => seo!.fields.find((field) => field.key === key)!;

const NEXT = [
  PKG('next'),
  { path: 'app/layout.tsx', text: `export const metadata = {\n  title: 'Acme',\n  description: 'Site wide'\n};\n\nexport default function Layout({ children }) {\n  return <html><body>{children}</body></html>;\n}\n` },
  { path: 'app/about/page.tsx', text: `export const metadata = {\n  title: 'About'\n};\n\nexport default function About() {\n  return <h1>About</h1>;\n}\n` }
];

describe('the page metadata rule table', () => {
  it('picks the framework from dependencies and the page from the route', () => {
    expect(seoOf(NEXT, '/about')).toMatchObject({ framework: Framework.NextApp, file: 'app/about/page.tsx' });
    expect(seoOf(NEXT, '/missing')).toBeNull();
  });

  it('shows what the layout gives as inherited', () => {
    const seo = seoOf(NEXT, '/about');

    expect(fieldOf(seo, SeoKey.Title)).toMatchObject({ value: 'About', origin: Origin.Page });
    expect(fieldOf(seo, SeoKey.Description)).toMatchObject({ value: 'Site wide', origin: Origin.Inherited, file: 'app/layout.tsx' });
    expect(fieldOf(seo, SeoKey.Image)).toMatchObject({ value: '', origin: Origin.Absent });
  });

  it('writes an inherited field on the page and leaves the layout alone', () => {
    const out = seoEdits(NEXT, '/about', { [SeoKey.Description]: 'About us' });

    expect(out).toEqual({ ok: true, files: [{ path: 'app/about/page.tsx', text: NEXT[2].text.replace("  title: 'About'\n", "  title: 'About',\n  description: 'About us'\n") }] });
  });

  it('flags a computed value as locked', () => {
    const files = [PKG('next'), { path: 'app/page.tsx', text: `export async function generateMetadata() {\n  return { title: 'x' };\n}\n` }];

    expect(fieldOf(seoOf(files, '/'), SeoKey.Title)).toMatchObject({ origin: Origin.Locked });
    expect(seoEdits(files, '/', { [SeoKey.Title]: 'y' })).toMatchObject({ ok: false });
  });

  it('maps next pages router files to next/head', () => {
    const files = [PKG('next'), { path: 'pages/index.tsx', text: `import Head from 'next/head';\n\nexport default function Home() {\n  return (\n    <>\n      <Head>\n        <title>Home</title>\n      </Head>\n      <h1>Hi</h1>\n    </>\n  );\n}\n` }];
    const out = seoEdits(files, '/', { [SeoKey.Description]: 'Hello' });

    expect(seoOf(files, '/')).toMatchObject({ framework: Framework.NextPages });
    expect(out).toMatchObject({ ok: true, files: [{ path: 'pages/index.tsx', text: expect.stringContaining('        <meta name="description" content="Hello" />\n      </Head>') }] });
  });

  it('maps sveltekit routes and reads the layout head as inherited', () => {
    const files = [
      PKG('@sveltejs/kit'),
      { path: 'src/routes/+layout.svelte', text: `<svelte:head>\n  <meta name="description" content="Everywhere" />\n</svelte:head>\n\n<slot />\n` },
      { path: 'src/routes/pricing/+page.svelte', text: `<svelte:head>\n  <title>Pricing</title>\n</svelte:head>\n\n<h1>Pricing</h1>\n` }
    ];
    const seo = seoOf(files, '/pricing');

    expect(seo).toMatchObject({ framework: Framework.SvelteKit });
    expect(fieldOf(seo, SeoKey.Description)).toMatchObject({ value: 'Everywhere', origin: Origin.Inherited });
    expect(seoEdits(files, '/pricing', { [SeoKey.Title]: 'Plans' })).toMatchObject({ ok: true, files: [{ text: expect.stringContaining('<title>Plans</title>') }] });
  });

  it('maps astro pages to the layout props', () => {
    const files = [PKG('astro'), { path: 'src/pages/index.astro', text: `---\nimport Layout from '../layouts/Layout.astro';\n---\n<Layout title="Home">\n  <h1>Hi</h1>\n</Layout>\n` }];

    expect(fieldOf(seoOf(files, '/'), SeoKey.Title)).toMatchObject({ value: 'Home', origin: Origin.Page });
    expect(seoEdits(files, '/', { [SeoKey.Description]: 'Hello' })).toMatchObject({ ok: true, files: [{ text: expect.stringContaining('<Layout title="Home" description="Hello">') }] });
  });

  it('maps nuxt pages', () => {
    const files = [PKG('nuxt'), { path: 'pages/about.vue', text: `<script setup>\nuseSeoMeta({ title: 'About' });\n</script>\n` }];

    expect(seoOf(files, '/about')).toMatchObject({ framework: Framework.Nuxt, file: 'pages/about.vue' });
    expect(seoEdits(files, '/about', { [SeoKey.Title]: 'Us' })).toMatchObject({ ok: true, files: [{ text: `<script setup>\nuseSeoMeta({ title: 'Us' });\n</script>\n` }] });
  });

  it('maps plain html pages without a framework', () => {
    const files = [{ path: 'index.html', text: `<html>\n<head>\n  <title>Home</title>\n</head>\n<body></body>\n</html>\n` }];

    expect(seoOf(files, '/')).toMatchObject({ framework: Framework.Html });
    expect(seoEdits(files, '/', { [SeoKey.Title]: 'Hi' })).toMatchObject({ ok: true, files: [{ text: expect.stringContaining('<title>Hi</title>') }] });
  });

  it('still finds the page when the repo snapshot has no manifest', () => {
    const files = [{ path: 'src/routes/+page.svelte', text: '<h1>Hi</h1>\n' }];

    expect(seoOf(files, '/')).toMatchObject({ framework: Framework.SvelteKit });
  });

  it('returns no file when nothing changes', () => {
    expect(seoEdits(NEXT, '/about', { [SeoKey.Title]: 'About' })).toEqual({ ok: true, files: [] });
  });
});

describe('translated metadata', () => {
  const files = [
    PKG('@sveltejs/kit'),
    PKG('svelte-i18n'),
    { path: 'src/routes/+page.svelte', text: `<script>\n  import { _ } from 'svelte-i18n';\n</script>\n\n<svelte:head>\n  <title>{$_('home.title')}</title>\n</svelte:head>\n` },
    { path: 'src/lib/i18n/en.json', text: '{\n  "home": {\n    "title": "Welcome"\n  }\n}\n' },
    { path: 'src/lib/i18n/it.json', text: '{\n  "home": {\n    "title": "Benvenuto"\n  }\n}\n' }
  ];
  const i18n = { context: { lang: 'it' }, dependencies: ['svelte-i18n'] };

  it('shows the active locale value and writes the message file', () => {
    const seo = seoOf(files, '/', i18n);
    const out = seoEdits(files, '/', { [SeoKey.Title]: 'Ciao' }, i18n);

    expect(fieldOf(seo, SeoKey.Title)).toMatchObject({ value: 'Benvenuto', origin: Origin.Translated });
    expect(out).toEqual({ ok: true, files: [{ path: 'src/lib/i18n/it.json', text: '{\n  "home": {\n    "title": "Ciao"\n  }\n}\n' }] });
  });

  it('locks the field when no translation is found', () => {
    expect(fieldOf(seoOf(files, '/'), SeoKey.Title)).toMatchObject({ origin: Origin.Locked });
  });
});

describe('locale segment routes', () => {
  const messages = [{ path: 'messages/en.json', text: '{"a":"b"}' }, { path: 'messages/it.json', text: '{"a":"c"}' }];

  it('maps a next [locale] folder to the page for every language prefix', () => {
    const files = [PKG('next'), ...messages, { path: 'app/[locale]/page.tsx', text: `export const metadata = { title: 'Home' };\n` }, { path: 'app/[locale]/about/page.tsx', text: `export default function A() {\n  return null;\n}\n` }];

    expect(seoOf(files, '/')).toMatchObject({ file: 'app/[locale]/page.tsx' });
    expect(seoOf(files, '/it')).toMatchObject({ file: 'app/[locale]/page.tsx' });
    expect(seoOf(files, '/it/about')).toMatchObject({ file: 'app/[locale]/about/page.tsx' });
    expect(seoEdits(files, '/it/about', { [SeoKey.Title]: 'Chi siamo' })).toMatchObject({ ok: true, files: [{ path: 'app/[locale]/about/page.tsx' }] });
  });

  it('maps sveltekit [[lang]] and astro [lang] folders', () => {
    const svelte = [PKG('@sveltejs/kit'), ...messages, { path: 'src/routes/[[lang]]/about/+page.svelte', text: '<h1>About</h1>\n' }];
    const astro = [PKG('astro'), ...messages, { path: 'src/pages/[lang]/index.astro', text: '<Layout title="Home"><h1>Hi</h1></Layout>\n' }];

    expect(seoOf(svelte, '/it/about')).toMatchObject({ file: 'src/routes/[[lang]]/about/+page.svelte' });
    expect(seoOf(svelte, '/about')).toMatchObject({ file: 'src/routes/[[lang]]/about/+page.svelte' });
    expect(seoOf(astro, '/it')).toMatchObject({ framework: Framework.Astro, file: 'src/pages/[lang]/index.astro' });
  });

  it('does not strip a prefix that is not a language of the site', () => {
    const files = [PKG('next'), ...messages, { path: 'app/[locale]/page.tsx', text: 'x' }];

    expect(seoOf(files, '/fr')).toBeNull();
  });
});
