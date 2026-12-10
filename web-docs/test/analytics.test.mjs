import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const frame = readFileSync(new URL('../src/components/PageFrame.astro', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('every docs page loads Vercel Analytics', () => {
  assert.match(frame, /import Analytics from '@vercel\/analytics\/astro'/);
  assert.match(frame, /<Analytics \/>/);
  assert.ok(pkg.dependencies['@vercel/analytics']);
});
