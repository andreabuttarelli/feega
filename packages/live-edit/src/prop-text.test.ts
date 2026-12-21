import { describe, expect, it } from 'vitest';
import { propText } from './prop-text';

type Case = { name: string; componentFile: string; component: string; pageFile: string; page: string; line: number; col: number };

const WAS = 'an IDE focused on what matters';
const NEXT = 'a design tool in your codebase';

const readOf = (files: Record<string, string>) => async (path: string) => files[path] ?? null;

const CASES: Case[] = [
  {
    name: 'Svelte',
    componentFile: 'src/Head.svelte',
    component: `<script lang="ts">\n  let { title, lead = '' }: { title: string; lead?: string } = $props();\n</script>\n\n<h2>{title}</h2>\n`,
    pageFile: 'src/routes/+page.svelte',
    page: `<script>\n  import Head from '../Head.svelte';\n</script>\n\n<Head title="${WAS}" />\n`,
    line: 5,
    col: 1
  },
  {
    name: 'React',
    componentFile: 'src/Head.tsx',
    component: `export function Head({ title }: { title: string }) {\n  return <h2>{title}</h2>;\n}\n`,
    pageFile: 'src/page.tsx',
    page: `import { Head } from './Head';\n\nexport const Page = () => <Head title="${WAS}" />;\n`,
    line: 2,
    col: 10
  },
  {
    name: 'Vue',
    componentFile: 'src/Head.vue',
    component: `<script setup lang="ts">\nconst props = defineProps<{ title: string }>();\n</script>\n\n<template>\n  <h2>{{ title }}</h2>\n</template>\n`,
    pageFile: 'src/App.vue',
    page: `<script setup>\nimport Head from './Head.vue';\n</script>\n\n<template>\n  <Head title="${WAS}" />\n</template>\n`,
    line: 6,
    col: 3
  },
  {
    name: 'Astro',
    componentFile: 'src/Head.astro',
    component: `---\nconst { title } = Astro.props;\n---\n<h2>{title}</h2>\n`,
    pageFile: 'src/pages/index.astro',
    page: `---\nimport Head from '../Head.astro';\n---\n<Head title="${WAS}" />\n`,
    line: 4,
    col: 1
  }
];

const SVELTE = CASES[0];
const SVELTE_AT = { file: SVELTE.componentFile, line: SVELTE.line, col: SVELTE.col };

const svelteOut = (page: string, value: string, was: string) =>
  propText(readOf({ [SVELTE.componentFile]: SVELTE.component, [SVELTE.pageFile]: page }), async () => [SVELTE.pageFile], SVELTE_AT, value, was);

const svelteUsing = (body: string, script = '') => `<script>\n  import Head from '../Head.svelte';\n${script}</script>\n\n${body}\n`;

describe('propText', () => {
  for (const c of CASES) {
    it(`${c.name}: writes the string literal passed at the call site`, async () => {
      const files = { [c.componentFile]: c.component, [c.pageFile]: c.page };
      const out = await propText(readOf(files), async () => [c.pageFile], { file: c.componentFile, line: c.line, col: c.col }, NEXT, WAS);

      expect(out).toEqual({ ok: true, changes: [{ path: c.pageFile, before: c.page, after: c.page.replace(WAS, NEXT) }] });
    });
  }

  it('writes a literal held in a local const of the call site', async () => {
    const page = svelteUsing('<Head title={TITLE} />', "  const TITLE = 'old title';\n");
    const out = await svelteOut(page, NEXT, 'old title');

    expect(out).toEqual({ ok: true, changes: [{ path: SVELTE.pageFile, before: page, after: page.replace('old title', NEXT) }] });
  });

  it('writes a field of an object in the call site file', async () => {
    const page = svelteUsing('<Head title={copy.title} />', "  const copy = { title: 'old title' };\n");
    const out = await svelteOut(page, NEXT, 'old title');

    expect(out).toEqual({ ok: true, changes: [{ path: SVELTE.pageFile, before: page, after: page.replace('old title', NEXT) }] });
  });

  it('picks the usage whose text is the one edited', async () => {
    const page = svelteUsing('<Head title="first" />\n<Head title="second" />');
    const out = await svelteOut(page, NEXT, 'second');

    expect(out).toEqual({ ok: true, changes: [{ path: SVELTE.pageFile, before: page, after: page.replace('"second"', `"${NEXT}"`) }] });
  });

  it('refuses when two usages show the same text', async () => {
    const out = await svelteOut(svelteUsing('<Head title="same" />\n<Head title="same" />'), NEXT, 'same');

    expect(out).toMatchObject({ ok: false });
  });

  it('leaves computed text alone', async () => {
    const out = await svelteOut(svelteUsing("<Head title={name + '!'} />", '  let { name } = $props();\n'), NEXT, 'x!');

    expect(out).toBeNull();
  });

  it('leaves an expression that is not a prop alone', async () => {
    const own = `<script>\n  const label = compute();\n</script>\n\n<h2>{label}</h2>\n`;
    const out = await propText(readOf({ 'src/A.svelte': own }), async () => [], { file: 'src/A.svelte', line: 5, col: 1 }, NEXT, 'x');

    expect(out).toBeNull();
  });

  it('escapes a quote typed into an attribute', async () => {
    const page = svelteUsing('<Head title="old" />');
    const out = await svelteOut(page, 'say "hi"', 'old');

    expect(out).toEqual({ ok: true, changes: [{ path: SVELTE.pageFile, before: page, after: page.replace('"old"', '"say &quot;hi&quot;"') }] });
  });
});
