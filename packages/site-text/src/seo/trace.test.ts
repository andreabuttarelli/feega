import { describe, expect, it } from 'vitest';
import { Origin, SeoKey, seoEdits, seoOf, type Seo } from './index';

const fieldOf = (seo: Seo | null, key: SeoKey) => seo!.fields.find((field) => field.key === key)!;

const SEO_MODULE = `import { SITE_URL } from './links';

export const HOME_META = {
  title: 'Feega: the visual editor',
  description: 'Edit your running app.'
} as const;

export const OG = {
  image: { url: \`\${SITE_URL}/og.png?v=\${__OG_IMAGE_VERSION__}\`, type: 'image/png' }
} as const;
`;

const HOME = `<script lang="ts">
  import Hero from '$lib/site/Hero.svelte';
  import { HOME_META } from '$lib/site/seo';
</script>

<svelte:head>
  <title>{HOME_META.title}</title>
  <meta name="description" content={HOME_META.description} />
  <meta property="og:title" content={HOME_META.title} />
  <meta property="og:description" content={HOME_META.description} />
</svelte:head>

<Hero />
`;

const LAYOUT = `<script lang="ts">
  import { page } from '$app/state';
  import { OG } from '$lib/site/seo';

  const ogImage = $derived(page.data.ogImage ?? OG.image.url);
</script>

<svelte:head>
  <meta property="og:image" content={ogImage} />
</svelte:head>

<slot />
`;

const LANDING = [
  { path: 'package.json', text: JSON.stringify({ devDependencies: { '@sveltejs/kit': '2.0.0' } }) },
  { path: 'src/routes/+layout.svelte', text: LAYOUT },
  { path: 'src/routes/+page.svelte', text: HOME },
  { path: 'src/lib/site/seo.ts', text: SEO_MODULE }
];

describe('a value computed from a literal in another module', () => {
  it('reads an object property imported through the lib alias as editable', () => {
    const seo = seoOf(LANDING, '/');

    expect(fieldOf(seo, SeoKey.Title)).toMatchObject({ value: 'Feega: the visual editor', origin: Origin.Traced, file: 'src/lib/site/seo.ts', line: 4 });
    expect(fieldOf(seo, SeoKey.Description)).toMatchObject({ value: 'Edit your running app.', origin: Origin.Traced, file: 'src/lib/site/seo.ts', line: 5 });
    expect(fieldOf(seo, SeoKey.OgTitle)).toMatchObject({ value: 'Feega: the visual editor', origin: Origin.Traced });
  });

  it('writes the new text into the module and leaves the page alone', () => {
    const out = seoEdits(LANDING, '/', { [SeoKey.Title]: 'Feega: design in code' });

    expect(out).toEqual({ ok: true, files: [{ path: 'src/lib/site/seo.ts', text: SEO_MODULE.replace('Feega: the visual editor', 'Feega: design in code') }] });
  });

  it('writes two traced fields of one module in one pass', () => {
    const out = seoEdits(LANDING, '/', { [SeoKey.Title]: 'A', [SeoKey.Description]: 'B' });

    expect(out).toMatchObject({ ok: true, files: [{ path: 'src/lib/site/seo.ts', text: expect.stringContaining("title: 'A',\n  description: 'B'") }] });
  });

  it('quotes the text the way the module does', () => {
    const out = seoEdits(LANDING, '/', { [SeoKey.Description]: "It's yours" });

    expect(out).toMatchObject({ ok: true, files: [{ text: expect.stringContaining("description: 'It\\'s yours'") }] });
  });

  it('keeps a value built from variables locked and points at where it is built', () => {
    const seo = seoOf(LANDING, '/');

    expect(fieldOf(seo, SeoKey.Image)).toMatchObject({ origin: Origin.Locked, file: 'src/routes/+layout.svelte', line: 5 });
    expect(seoEdits(LANDING, '/', { [SeoKey.Image]: '/og.png' })).toMatchObject({ ok: false });
  });
});

describe('a value computed from a constant of the same file', () => {
  const PAGE = `<script>\n  const TITLE = 'Pricing';\n</script>\n\n<svelte:head>\n  <title>{TITLE}</title>\n</svelte:head>\n`;
  const files = [{ path: 'package.json', text: JSON.stringify({ devDependencies: { '@sveltejs/kit': '2.0.0' } }) }, { path: 'src/routes/pricing/+page.svelte', text: PAGE }];

  it('is editable and writes the constant', () => {
    expect(fieldOf(seoOf(files, '/pricing'), SeoKey.Title)).toMatchObject({ value: 'Pricing', origin: Origin.Traced, file: 'src/routes/pricing/+page.svelte', line: 2 });
    expect(seoEdits(files, '/pricing', { [SeoKey.Title]: 'Plans' })).toEqual({ ok: true, files: [{ path: 'src/routes/pricing/+page.svelte', text: PAGE.replace("'Pricing'", "'Plans'") }] });
  });

  it('writes the page tags and the constant together', () => {
    const more = [files[0], { path: files[1].path, text: PAGE.replace('<title>', '<meta name="description" content="Old" />\n  <title>') }];
    const out = seoEdits(more, '/pricing', { [SeoKey.Title]: 'Plans', [SeoKey.Description]: 'New' });

    expect(out).toMatchObject({ ok: true, files: [{ text: expect.stringContaining("const TITLE = 'Plans'") }] });
    expect(out).toMatchObject({ ok: true, files: [{ text: expect.stringContaining('content="New"') }] });
  });
});

describe('a value that cannot be traced', () => {
  const PAGE = `<script>\n  let { data } = $props();\n</script>\n\n<svelte:head>\n  <title>{data.post.title} | Blog</title>\n  <meta name="description" content={\`About \${data.post.title}\`} />\n</svelte:head>\n`;
  const files = [{ path: 'package.json', text: JSON.stringify({ devDependencies: { '@sveltejs/kit': '2.0.0' } }) }, { path: 'src/routes/blog/+page.svelte', text: PAGE }];

  it('stays locked and names the line of the tag', () => {
    const seo = seoOf(files, '/blog');

    expect(fieldOf(seo, SeoKey.Title)).toMatchObject({ origin: Origin.Locked, file: 'src/routes/blog/+page.svelte', line: 6 });
    expect(fieldOf(seo, SeoKey.Description)).toMatchObject({ origin: Origin.Locked, line: 7 });
  });
});
