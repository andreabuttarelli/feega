import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { faqFromBody } from '../src/faq.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const MIN_WORDS = 1000;
const MIN_FAQ = 3;
const SECTIONS = ['## The short version', '## How we checked', '## Try it in 2 minutes', '## Mistakes people make', '## Questions', '## Sources', '## Read next'];
const SLUGS = ['edit-content-in-your-repo-without-a-headless-cms', 'share-your-localhost-for-design-review', 'design-with-your-team-on-the-real-code-live'];

const read = (slug) => readFileSync(resolve(ROOT, `src/content/posts/${slug}.mdx`), 'utf8');
const prose = (source) => source.replace(/```[\s\S]*?```/g, '').replace(/^---[\s\S]*?---/, '').replace(/^import .*$/gm, '');

for (const slug of SLUGS) {
  test(`${slug} has the page template, a cover and at least 1000 words`, () => {
    const source = read(slug);
    for (const heading of SECTIONS) {
      assert.ok(source.includes(`\n${heading}\n`), heading);
    }
    assert.ok(existsSync(resolve(ROOT, `public/covers/${slug}.png`)));
    assert.ok(prose(source).split(/\s+/).filter((w) => /\w/.test(w)).length >= MIN_WORDS);
    assert.ok(faqFromBody(source).length >= MIN_FAQ);
  });

  test(`${slug} reads like a person wrote it`, () => {
    const text = prose(read(slug));
    assert.doesNotMatch(text, /—/);
    assert.doesNotMatch(text, /\bit(?:’|')?s not\b/i);
    assert.doesNotMatch(text, /seamless|game[- ]changer|revolution|unlock|supercharg/i);
    assert.doesNotMatch(text, /;/);
  });
}
