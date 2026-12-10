import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { docsPages } from '../src/docs-pages.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const { redirects } = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8'));

const pattern = (source) =>
  new RegExp(
    '^' +
      source
        .replace(/:(\w+)\*/g, '(?<$1>.*)')
        .replace(/:(\w+)\(([^)]+)\)/g, '(?<$1>$2)')
        .replace(/:(\w+)(?!\()/g, '(?<$1>[^/]+)') +
      '$'
  );

const redirected = (path) => redirects.some((r) => pattern(r.source).test(path));

test('no redirect swallows a page that exists', () => {
  const swallowed = docsPages()
    .filter((p) => p.id !== 'index')
    .map((p) => `/${p.id}/`)
    .filter(redirected);
  assert.deepEqual(swallowed, []);
});

test('/install/ goes to the install page, since trailingSlash adds the slash before redirects run', () => {
  const rule = redirects.find((r) => pattern(r.source).test('/install/'));
  assert.equal(rule?.destination, '/getting-started/install/');
});
