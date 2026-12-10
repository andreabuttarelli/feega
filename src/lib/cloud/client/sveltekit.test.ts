import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { PREVIEW_BUILD_ENV, PREVIEW_OUT_DIR } from './client-preview';
import { PREVIEW_BASE_PLACEHOLDER } from '../preview-placeholder';
import { PrefixKept, sveltekitInVm, sveltekitOutOfVm } from './sveltekit';

const text = (s: string) => new TextEncoder().encode(s);

test('a SvelteKit app is served under the preview prefix of its port', () => {
  const files = sveltekitInVm({ 'svelte.config.js': text('export default { kit: {} }'), 'src/app.html': text('<html>') });

  assert.equal(files.prefix, PrefixKept.Yes);
  assert.deepEqual(new TextDecoder().decode(files.files['svelte.config.vm-base.js']), 'export default { kit: {} }');
  assert.match(new TextDecoder().decode(files.files['svelte.config.js']), /import config from '\.\/svelte\.config\.vm-base\.js'/);
  assert.match(new TextDecoder().decode(files.files['svelte.config.js']), /base: `\/preview\/\$\{process\.env\.PORT\}`/);
});

test('any other app is mounted as it is', () => {
  const original = { 'vite.config.js': text('x') };

  assert.deepEqual(sveltekitInVm(original), { files: original, prefix: PrefixKept.No });
});

test('the exported files carry the user config back under its own name', () => {
  const inVm = sveltekitInVm({ 'svelte.config.js': text('export default { kit: { x: 1 } }') }).files;

  assert.deepEqual(sveltekitOutOfVm(inVm), { 'svelte.config.js': text('export default { kit: { x: 1 } }') });
  assert.deepEqual(sveltekitOutOfVm({ 'a.js': text('a') }), { 'a.js': text('a') });
});

const adapterDir = mkdtempSync(join(tmpdir(), 'adapter-'));
writeFileSync(join(adapterDir, 'package.json'), JSON.stringify({ name: 'adapter-static', type: 'module' }));
writeFileSync(join(adapterDir, 'index.js'), 'export default (options) => ({ name: "static", options });');

async function configIn(env: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'kit-'));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  const served = sveltekitInVm({
    'svelte.config.js': text("export default { preprocess: 'p', kit: { adapter: { name: 'auto' }, alias: { a: 'b' }, prerender: { crawl: false } } }")
  }).files;
  Object.entries(served).forEach(([path, bytes]) => writeFileSync(join(dir, path), bytes));

  const saved = { ...process.env };
  Object.assign(process.env, { PORT: '4173', ...env });
  try {
    return (await import(`${pathToFileURL(join(dir, 'svelte.config.js')).href}?${Math.random()}`)).default;
  } finally {
    process.env = saved;
  }
}

test('the dev server keeps the user adapter and the port prefix', async () => {
  const config = await configIn({});

  assert.deepEqual(config.kit.adapter, { name: 'auto' });
  assert.equal(config.kit.paths.base, '/preview/4173');
});

test('a preview build swaps any adapter for a static one with an SPA fallback, and keeps the rest of the user config', async () => {
  const config = await configIn({ [PREVIEW_BUILD_ENV]: pathToFileURL(join(adapterDir, 'index.js')).href });

  assert.equal(config.preprocess, 'p');
  assert.deepEqual(config.kit.alias, { a: 'b' });
  assert.deepEqual(config.kit.adapter.options, { pages: PREVIEW_OUT_DIR, assets: PREVIEW_OUT_DIR, fallback: 'index.html', precompress: false, strict: false });
  assert.deepEqual(config.kit.paths, { base: PREVIEW_BASE_PLACEHOLDER, relative: false });
  assert.deepEqual(config.kit.prerender, { crawl: false, entries: ['*'], handleHttpError: 'warn', handleMissingId: 'warn', handleEntryGeneratorMismatch: 'warn' });
});
