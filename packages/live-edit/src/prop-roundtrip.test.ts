import { describe, expect, it } from 'vitest';
import { applyProps } from './apply-props';
import type { Json } from './prop-syntax';
import { readProps } from './read-props';

type Framework = { name: string; file: string; component: string; page: (tag: string) => string; tag: string };

const wrap = (before: string, after: string) => (tag: string) => `${before}${tag}${after}`;

const FRAMEWORKS: Framework[] = [
  { name: 'JSX', file: 'src/Home.tsx', component: 'src/Card.tsx', page: wrap("import Card from './Card';\n\nexport default () => (\n  <main>\n    ", '\n  </main>\n);\n'), tag: '<Card   title="Old"   size={2} />' },
  { name: 'Vue', file: 'src/Home.vue', component: 'src/Card.vue', page: wrap("<script setup>\nimport Card from './Card.vue';\n</script>\n\n<template>\n  <main>\n    ", '\n  </main>\n</template>\n'), tag: '<Card   title="Old"   :size="2" />' },
  { name: 'Svelte', file: 'src/Home.svelte', component: 'src/Card.svelte', page: wrap("<script>\n  import Card from './Card.svelte';\n</script>\n\n<main>\n  ", '\n</main>\n'), tag: '<Card   title="Old"   size={2} />' },
  { name: 'Astro', file: 'src/Home.astro', component: 'src/Card.astro', page: wrap("---\nimport Card from './Card.astro';\n---\n<main>\n  ", '\n</main>\n'), tag: '<Card   title="Old"   size={2} />' }
];

const VALUES: Record<string, Json> = {
  text: 'Hello world',
  multiline: 'first line\nsecond line',
  'text with quotes': 'say "hi" and it\'s fine',
  'text with braces': 'a {b} c',
  color: '#ff0066',
  'color function': 'oklch(0.7 0.1 200)',
  'image url': 'https://cdn.example.com/a b.png?x=1&y=2',
  'image path': '/images/hero.png',
  link: '/pricing#plans',
  font: '"Inter", sans-serif',
  integer: 7,
  negative: -3,
  decimal: 0.25,
  on: true,
  off: false,
  'string list': ['a', 'b'],
  'object list': [{ id: 1, label: 'x' }, { id: 2, label: 'y' }],
  object: { a: 1, nested: { b: 'two', on: true } },
  date: { $date: '2026-01-01T00:00:00.000Z' }
};

const locate = (page: string) => {
  const lines = page.split('\n');
  const line = lines.findIndex((l) => l.includes('<main')) + 1;

  return { line, col: lines[line - 1].indexOf('<main') + 1 };
};

const read = (file: string, page: string) => async (path: string) => (path === file ? page : null);

describe.each(FRAMEWORKS)('prop round trip in $name', (framework) => {
  const page = framework.page(framework.tag);
  const usage = { file: framework.file, ...locate(page) };

  it.each(Object.entries(VALUES))('writes %s and reads it back', async (_label, value) => {
    const applied = await applyProps(read(framework.file, page), { component: framework.component, usage, set: { extra: value }, remove: [] });
    expect(applied.ok).toBe(true);
    if (!applied.ok) {
      return;
    }

    const back = await readProps(read(framework.file, applied.change.after), { component: framework.component, usage });
    expect(back.ok && back.values.extra).toEqual(value);
  });

  it.each(Object.entries(VALUES))('changes only the tag when writing %s', async (_label, value) => {
    const applied = await applyProps(read(framework.file, page), { component: framework.component, usage, set: { extra: value }, remove: [] });
    if (!applied.ok) {
      throw new Error(applied.reason);
    }

    const [head, tail] = framework.page('@@').split('@@');

    expect(applied.change.after.startsWith(head)).toBe(true);
    expect(applied.change.after.endsWith(tail)).toBe(true);
    expect(applied.change.after).toContain('title="Old"');
  });

  it('resets a prop by removing its attribute and keeping the rest', async () => {
    const applied = await applyProps(read(framework.file, page), { component: framework.component, usage, set: {}, remove: ['title'] });
    if (!applied.ok) {
      throw new Error(applied.reason);
    }

    expect(applied.change.after).not.toContain('title=');
    expect(applied.change.after).toContain('size');
  });
});
