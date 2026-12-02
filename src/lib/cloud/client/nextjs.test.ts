import { test } from 'vitest';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LINK_WASM_SWC, nextInVm, nextOutOfVm } from './nextjs';

const text = (s: string) => new TextEncoder().encode(s);
const json = (o: unknown) => text(JSON.stringify(o, null, 2));
const read = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes));
const decoded = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const nextApp = (dev: string, next = '15.1.0') => json({ scripts: { dev }, dependencies: { next } });

const DEV_PHASE = 'phase-development-server';
const webpackOf = () => ({ module: { rules: [] } });

async function loaded(files: Record<string, Uint8Array>) {
  const dir = await mkdtemp(join(tmpdir(), 'feega-next-'));
  await Promise.all(Object.entries(files).map(([path, bytes]) => writeFile(join(dir, path), bytes)));
  const configPath = Object.keys(files).find((path) => /^next\.config\.m?js$/.test(path));

  return (await import(pathToFileURL(join(dir, configPath as string)).href)).default;
}

test('a Next 15 app drops Turbopack, which has no wasm build', () => {
  const files = nextInVm({ 'package.json': nextApp('next dev --turbopack') });

  assert.equal(read(files['package.json']).scripts.dev, `${LINK_WASM_SWC} && next dev`);
});

test('a Next 16 app runs on webpack, since Turbopack is its default', () => {
  const files = nextInVm({ 'package.json': nextApp('next dev', '^16.0.0') });

  assert.equal(read(files['package.json']).scripts.dev, `${LINK_WASM_SWC} && next dev --webpack`);
});

test('a Next 16 dev script that is not a next command is left without the webpack flag, which its runner would reject', () => {
  const files = nextInVm({ 'package.json': nextApp('run-p db-server:file dev:*', '^16.0.0') });

  assert.equal(read(files['package.json']).scripts.dev, `${LINK_WASM_SWC} && run-p db-server:file dev:*`);
});

test('the dev parts of a composite dev script run on webpack too', () => {
  const scripts = { dev: 'run-p db-server:file dev:*', 'dev:next': 'next dev --turbopack', 'dev:spotlight': 'spotlight-sidecar' };
  const files = nextInVm({ 'package.json': json({ scripts, dependencies: { next: '^16.0.0' } }) });

  assert.equal(read(files['package.json']).scripts['dev:next'], 'next dev --webpack');
  assert.equal(read(files['package.json']).scripts['dev:spotlight'], 'spotlight-sidecar');
});

test('an unpinned Next is taken as the newest major', () => {
  const files = nextInVm({ 'package.json': nextApp('next dev --turbo', 'latest') });

  assert.equal(read(files['package.json']).scripts.dev, `${LINK_WASM_SWC} && next dev --webpack`);
});

test('the wasm SWC of the locked Next version is installed, since Next fails to download it in the VM', () => {
  const files = nextInVm({
    'package.json': nextApp('next dev', '^15.0.0'),
    'package-lock.json': json({ packages: { 'node_modules/next': { version: '15.1.0' } } })
  });

  assert.equal(read(files['package.json']).devDependencies['@next/swc-wasm-nodejs'], '15.1.0');
});

test('without a lockfile the wasm SWC follows the Next range', () => {
  const files = nextInVm({ 'package.json': json({ scripts: { dev: 'next dev' }, dependencies: { next: '^16.0.0' }, devDependencies: { typescript: '5' } }) });

  assert.deepEqual(read(files['package.json']).devDependencies, { typescript: '5', '@next/swc-wasm-nodejs': '^16.0.0' });
});

test('the user config moves aside and a wrapper of the same kind takes its name', () => {
  const files = nextInVm({ 'package.json': nextApp('next dev'), 'next.config.ts': text('export default { output: "standalone" };') });

  assert.equal(decoded(files['next.config.vm-user.ts']), 'export default { output: "standalone" };');
  assert.match(decoded(files['next.config.ts']), /import user from '\.\/next\.config\.vm-user\.ts'/);
});

test('a CommonJS config gets a CommonJS wrapper', () => {
  const files = nextInVm({ 'package.json': nextApp('next dev'), 'next.config.js': text('module.exports = {};') });

  assert.match(decoded(files['next.config.js']), /require\('\.\/next\.config\.vm-user\.js'\)/);
});

test('the wrapper maps JSX to source in dev, after the user webpack hook', async () => {
  const user = 'export default (phase) => ({ phase, webpack: (config) => ({ ...config, user: true }) });';
  const config = await (await loaded(nextInVm({ 'package.json': nextApp('next dev'), 'next.config.mjs': text(user) })))(DEV_PHASE, {});

  const webpack = config.webpack(webpackOf(), { dev: true, dir: '/app' });

  assert.equal(config.phase, DEV_PHASE);
  assert.equal(webpack.user, true);
  assert.equal(webpack.module.rules.length, 1);
  assert.match(webpack.module.rules[0].use[0].loader, /node_modules\/\.feega-inspect\/next-loader\.cjs$/);
  assert.deepEqual(webpack.module.rules[0].use[0].options, { root: '/app' });
  assert.equal(config.webpack(webpackOf(), { dev: false, dir: '/app' }).module.rules.length, 0);
});

test('an app without a config gets a wrapper of an empty one', async () => {
  const files = nextInVm({ 'package.json': nextApp('next dev') });
  const config = await (await loaded(files))(DEV_PHASE, {});

  assert.equal(config.webpack(webpackOf(), { dev: true, dir: '/app' }).module.rules.length, 1);
});

test('any other app is mounted as it is', () => {
  const original = { 'package.json': json({ scripts: { dev: 'vite' }, dependencies: { vite: '6' } }) };

  assert.deepEqual(nextInVm(original), original);
  assert.deepEqual(nextInVm({ 'a.js': text('a') }), { 'a.js': text('a') });
});

test('the exported files carry the original package.json and the edited user config back', () => {
  const original = { 'package.json': nextApp('next dev --turbopack'), 'next.config.ts': text('export default {};'), 'a.js': text('a') };
  const inVm = { ...nextInVm(original), 'next.config.vm-user.ts': text('export default { edited: true };') };

  assert.deepEqual(nextOutOfVm(inVm, original), { ...original, 'next.config.ts': text('export default { edited: true };') });
});

test('the exported files lose the wrapper an app without a config was given', () => {
  const original = { 'package.json': nextApp('next dev') };

  assert.deepEqual(nextOutOfVm(nextInVm(original), original), original);
  assert.deepEqual(nextOutOfVm({ 'a.js': text('a') }, { 'a.js': text('a') }), { 'a.js': text('a') });
});

test('the exported files leave out the next-env.d.ts Next writes at start', () => {
  const original = { 'package.json': nextApp('next dev'), 'next.config.ts': text('export default {};') };
  const inVm = { ...nextInVm(original), 'next-env.d.ts': text('/// <reference types="next" />') };

  assert.deepEqual(nextOutOfVm(inVm, original), original);
  assert.deepEqual(nextOutOfVm({ 'next-env.d.ts': text('x') }, { 'next-env.d.ts': text('y') }), { 'next-env.d.ts': text('x') });
});
