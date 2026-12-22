import { execFileSync } from 'node:child_process';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { versionToBuild } from './release-version.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const INSPECT_DIST = here('../inspect/dist/');
const readJson = async (path) => JSON.parse(await readFile(here(path), 'utf8'));
const { version: repoVersion } = await readJson('../inspect/package.json');
const version = await versionToBuild({ argv: process.argv, env: process.env, fallback: repoVersion });
const { private: _, scripts: __, ...manifest } = await readJson('package.json');

execFileSync(process.execPath, [here('../inspect/build.mjs')], { stdio: 'inherit' });

await rm(here('dist'), { recursive: true, force: true });
await build({
  entryPoints: [here('src/cli.ts')],
  outfile: here('dist/cli.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['bufferutil', 'utf-8-validate', '@babel/preset-*'],
  define: { FEEGA_VERSION: JSON.stringify(version) },
  banner: { js: '#!/usr/bin/env node' }
});
await build({ entryPoints: [here('src/check/page-entry.js')], outfile: here('dist/check-page.js'), bundle: true, platform: 'browser', format: 'iife', target: 'es2020', minify: true });
await build({ entryPoints: [here('../packages/site-grade/src/inpage.ts')], outfile: here('dist/grade-page.js'), bundle: true, platform: 'browser', format: 'iife', target: 'es2020', minify: true });
await cp(`${INSPECT_DIST}webview`, here('dist/webview'), { recursive: true });
await cp(`${INSPECT_DIST}launcher`, here('dist/launcher'), { recursive: true });
await cp(`${INSPECT_DIST}library.json`, here('dist/library.json'));
await cp(`${INSPECT_DIST}changelog.json`, here('dist/changelog.json'));
await writeFile(here('dist/package.json'), `${JSON.stringify({ ...manifest, version, bin: { feega: 'cli.cjs' }, files: undefined }, null, 2)}\n`);
await cp(here('README.md'), here('dist/README.md'));
