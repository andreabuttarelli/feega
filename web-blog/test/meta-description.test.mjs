import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const MIN = 120;
const MAX = 160;
const site = readFileSync(new URL('../src/site.ts', import.meta.url), 'utf8');
const tagsIndex = readFileSync(new URL('../src/pages/tags/index.astro', import.meta.url), 'utf8');

const quoted = (source, name) => source.match(new RegExp(`${name} = '([^']+)'`))?.[1] ?? '';

test('the site description is long enough for search results and not truncated', () => {
  const text = quoted(site, 'SITE_DESCRIPTION');
  assert.ok(text.length >= MIN && text.length <= MAX, `${text.length} chars`);
});

test('the tags index has its own description of the right length', () => {
  const text = quoted(site, 'TAGS_DESCRIPTION');
  assert.ok(text.length >= MIN && text.length <= MAX, `${text.length} chars`);
  assert.match(tagsIndex, /description=\{TAGS_DESCRIPTION\}/);
});
