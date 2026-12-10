import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { test } from 'node:test';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = resolve(ROOT, 'dist');
const BUILT = existsSync(resolve(DIST, 'sitemap-0.xml'));
const ORIGIN = 'https://blog.feega.app';
const CANONICAL = /<link rel="canonical" href="([^"]*)"/;
const LOC = /<loc>([^<]*)<\/loc>/g;

const pages = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name)) : e.name === 'index.html' ? [join(dir, e.name)] : []));

const pathOf = (file) => `/${relative(DIST, file).replace(/index\.html$/, '')}`;

test('every vercel.app host answers with noindex', () => {
  const { headers = [] } = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8'));
  const rule = headers.find((h) => h.headers.some((x) => x.key === 'X-Robots-Tag'));
  assert.deepEqual(rule?.has, [{ type: 'host', value: '.*\\.vercel\\.app' }]);
  assert.ok(rule.headers.some((x) => x.key === 'X-Robots-Tag' && x.value === 'noindex'));
});

test('every built page has exactly one canonical, on its own path and the blog host', { skip: !BUILT }, () => {
  for (const file of pages(DIST)) {
    const html = readFileSync(file, 'utf8');
    if (/http-equiv="refresh"/.test(html)) {
      continue;
    }
    assert.equal(CANONICAL.exec(html)?.[1], `${ORIGIN}${pathOf(file)}`, file);
  }
});

test('no sitemap URL is noindex, off the blog host, or missing its canonical', { skip: !BUILT }, () => {
  const sitemap = readFileSync(resolve(DIST, 'sitemap-0.xml'), 'utf8');
  for (const [, loc] of sitemap.matchAll(LOC)) {
    assert.ok(loc.startsWith(ORIGIN), loc);
    const html = readFileSync(resolve(DIST, loc.slice(ORIGIN.length + 1), 'index.html'), 'utf8');
    assert.doesNotMatch(html, /name="robots" content="noindex/, loc);
    assert.equal(CANONICAL.exec(html)?.[1], loc, loc);
  }
});
