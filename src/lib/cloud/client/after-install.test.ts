import { test } from 'vitest';
import assert from 'node:assert/strict';
import { withoutDenoDownload, peerConflictIn, esmEntryOf, syncFailureOf, syncStepsOf, syncToleratedBy, withPluginsFromFile, withoutAwaitedVersion } from './after-install';

const VITE_6_EXPORTS: Record<string, unknown> = { '.': { import: './dist/node/index.js', require: './index.cjs', 'module-sync': './dist/node/index.js' }, './client': { types: './client.d.ts' } };

test('a SvelteKit app syncs its generated files, which an install without scripts never writes', () => {
  assert.deepEqual(syncStepsOf({ devDependencies: { '@sveltejs/kit': '^2.15.0', vite: '^6.0.7' } }), [{ pkg: '@sveltejs/kit', bin: 'svelte-kit', args: ['sync'] }]);
});

test('a Nuxt app prepares its generated files', () => {
  assert.deepEqual(syncStepsOf({ dependencies: { nuxt: '^3.0.0' } }), [{ pkg: 'nuxt', bin: 'nuxi', args: ['prepare'] }]);
});

test('an app of no known framework syncs nothing', () => {
  assert.deepEqual(syncStepsOf({ dependencies: { react: '^19.0.0' } }), []);
});

test('Vite resolves to its ES module entry, because the VM resolver prefers require and the CJS build of Vite 6 lacks buildErrorMessage', () => {
  const pkg = { name: 'vite', version: '6.4.3', exports: VITE_6_EXPORTS };

  const exports = esmEntryOf(pkg)?.exports;

  assert.deepEqual(exports?.['.'], { import: './dist/node/index.js', 'module-sync': './dist/node/index.js' });
  assert.deepEqual(exports?.['./client'], VITE_6_EXPORTS['./client']);
});

test('a Vite with no CJS entry is left as it is', () => {
  assert.equal(esmEntryOf({ name: 'vite', version: '7.1.0', exports: { '.': './dist/node/index.js' } }), null);
});

test('a package not known to break in CJS keeps its require entry', () => {
  assert.equal(esmEntryOf({ name: 'react', exports: VITE_6_EXPORTS }), null);
});

const SVELTE_SYNC = { pkg: '@sveltejs/kit', bin: 'svelte-kit', args: ['sync'] };

test('a sync that fails stops the open with its own error and the last lines it printed', () => {
  const output = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'].join('\n');

  const message = syncFailureOf(SVELTE_SYNC, 1, output)?.message;

  assert.ok(message?.startsWith('svelte-kit sync exited with 1'));
  assert.ok(message?.endsWith('twelve'));
  assert.ok(!message?.includes('one\n'));
});

test('a sync that succeeds is no failure', () => {
  assert.equal(syncFailureOf(SVELTE_SYNC, 0, ''), null);
});

test('a failed sync the repo own prepare script tolerates does not stop the open', () => {
  assert.equal(syncToleratedBy({ scripts: { prepare: 'svelte-kit sync || echo ""' } }, SVELTE_SYNC), true);
});

test('a failed sync stops the open when prepare does not tolerate it', () => {
  assert.equal(syncToleratedBy({ scripts: { prepare: 'svelte-kit sync' } }, SVELTE_SYNC), false);
  assert.equal(syncToleratedBy({}, SVELTE_SYNC), false);
});

const KIT_SYNC_UTILS = "import { import_peer } from '../../utils/import.js';\n\n/** @type {{ VERSION: string }} */\nconst { VERSION } = await import_peer('svelte/compiler');\n\nconst previous_contents = new Map();\n";

test('kit sync reads the Svelte version without a top-level await, which the VM does not wait for before running its importers', () => {
  const patched = withoutAwaitedVersion(KIT_SYNC_UTILS);

  assert.ok(patched?.includes("import { VERSION } from 'svelte/compiler';"));
  assert.ok(!patched?.includes('await'));
});

test('a kit sync already without the awaited version is left as it is', () => {
  assert.equal(withoutAwaitedVersion(withoutAwaitedVersion(KIT_SYNC_UTILS) ?? ''), null);
});

const INLANG_IMPORT = 'const { default: module } = await import(/* @vite-ignore */ moduleAsURL);';
const INLANG_PLUGINS = `let moduleAsURL;
if (process.versions.bun) {
    moduleAsURL = URL.createObjectURL(new Blob([moduleAsText], { type: "text/javascript" }));
}
else {
    moduleAsURL = "data:text/javascript;base64," + btoa(moduleAsText);
}
${INLANG_IMPORT}`;

test('inlang plugins load from a file, because the VM resolver cannot import a data URL', () => {
  const patched = withPluginsFromFile(INLANG_PLUGINS);

  assert.ok(patched?.includes('writeFileSync'));
  assert.ok(!patched?.includes('data:text/javascript'));
  assert.ok(patched?.includes(INLANG_IMPORT));
});

test('inlang plugins already loaded from a file are left as they are', () => {
  assert.equal(withPluginsFromFile(withPluginsFromFile(INLANG_PLUGINS) ?? ''), null);
});

test("an install that failed on a peer conflict is retried with legacy peer deps", () => {
  assert.equal(peerConflictIn("npm error code ERESOLVE\nnpm error Could not resolve dependency"), true);
  assert.equal(peerConflictIn("npm error code E404"), false);
});

const DOWNLOAD_RETRY = "const downloadWithRetry = async (targetDirectory, versionRange, logger) => await pRetry(async () => await download(targetDirectory, versionRange), {\n    retries: 3,\n});";

test('the Netlify edge bundler stops downloading Deno, a native binary the VM cannot run', () => {
  const patched = withoutDenoDownload(`import pRetry from 'p-retry';\n${DOWNLOAD_RETRY}\nconst download = async () => {};`) as string;

  assert.match(patched, /const downloadWithRetry = async \(\) => \{ throw new Error\('Deno is a native binary/);
});

test('a bundler that already skips the download, or another file, is left alone', () => {
  assert.equal(withoutDenoDownload('const x = 1;'), null);
  assert.equal(withoutDenoDownload(withoutDenoDownload(DOWNLOAD_RETRY) as string), null);
});
