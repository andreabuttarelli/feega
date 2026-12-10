import { test } from 'vitest';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_ASSETS, Need, vendorPathsIn } from './vendor-assets';
import { PACKS, missingPacks } from '../../../../scripts/cloud-vendor-packs.ts';

const RUNTIME_ASSETS = 'node_modules/@vivari/core/dist/assets';

const kernelWorker = () => readFileSync(join(RUNTIME_ASSETS, readdirSync(RUNTIME_ASSETS).find((name) => name.startsWith('kernel-worker-')) as string), 'utf-8');

test('vendorPathsIn lists the vendor files a worker names as string constants', () => {
  const source = 'const A = "vendor/pnpm-pack.bin";\nconst B = "vendor/depcache/index.json";\nvendorUrl("vendor/pyodide/");';

  assert.deepEqual(vendorPathsIn(source), ['vendor/depcache/index.json', 'vendor/pnpm-pack.bin', 'vendor/pyodide/']);
});

test('every vendor asset the Vivari runtime can request is classified', () => {
  const unclassified = vendorPathsIn(kernelWorker()).filter((path) => !(path in VENDOR_ASSETS));

  assert.deepEqual(unclassified, []);
});

test('every vendor asset the table lists is still requested by the runtime', () => {
  const requested = new Set(vendorPathsIn(kernelWorker()));

  assert.deepEqual(
    Object.keys(VENDOR_ASSETS).filter((path) => !requested.has(path)),
    []
  );
});

const packManagers = () =>
  Object.entries(VENDOR_ASSETS)
    .filter(([, need]) => need === Need.PackageManager)
    .map(([path]) => path.replace('vendor/', ''));

test('every package manager pack is committed or built by the build', () => {
  const built = PACKS.map((pack: { file: string }) => pack.file);
  const unaccounted = packManagers().filter((file) => !built.includes(file) && !existsSync(join('static/vendor', file)));

  assert.deepEqual(unaccounted, []);
});

test('the build runs the pack script before the app is built', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf-8')).scripts;

  assert.ok(scripts.prebuild.includes('scripts/cloud-vendor-packs.ts'));
});

test('the packs the build writes are not committed', () => {
  const ignored = readFileSync('.gitignore', 'utf-8');

  assert.ok(PACKS.every((pack: { file: string }) => ignored.includes(`/static/vendor/${pack.file}`)));
});

test('the production deploy keeps the packs between runs', () => {
  const deploy = readFileSync('.github/workflows/deploy.yml', 'utf-8');

  assert.ok(deploy.includes('static/vendor'));
  assert.ok(deploy.includes("hashFiles('scripts/cloud-vendor-packs.ts')"));
});

test('a pack that is missing after the script ran stops the build', () => {
  assert.deepEqual(missingPacks(['pnpm-pack.bin']), ['yarn-pack.bin', 'corepack-pack.bin']);
  assert.deepEqual(missingPacks(['pnpm-pack.bin', 'yarn-pack.bin', 'corepack-pack.bin']), []);
});
