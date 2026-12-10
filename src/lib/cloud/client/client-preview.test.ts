import { test } from 'vitest';
import assert from 'node:assert/strict';
import { PREVIEW_BUILD_ENV, PREVIEW_OUT_DIR, buildPlanOf, uploadOf } from './client-preview';

const pkg = (deps: Record<string, string>) => ({ scripts: { build: 'x' }, devDependencies: deps });

test('a Vite app builds into dist with nothing to add', () => {
  assert.deepEqual(buildPlanOf(pkg({ vite: '5' }), {}), { command: ['npm', 'run', 'build'], outDir: 'dist', env: {}, install: [], notices: [] });
});

test('a SvelteKit app builds statically whatever its adapter, without touching package.json', () => {
  const plan = buildPlanOf(pkg({ '@sveltejs/kit': '^2.5.0', '@sveltejs/adapter-auto': '^3', vite: '5' }), {});

  assert.equal(plan.error, undefined);
  assert.equal(plan.outDir, PREVIEW_OUT_DIR);
  assert.match(plan.env?.[PREVIEW_BUILD_ENV] as string, /^file:\/\/\/tmp\/feega-preview\/node_modules\/@sveltejs\/adapter-static\//);
  assert.deepEqual(plan.install, [['install', '--prefix', '/tmp/feega-preview', '--legacy-peer-deps', '--no-audit', '--no-fund', '--ignore-scripts', '@sveltejs/adapter-static@^3.0.0']]);
});

test('the static adapter matches the Kit major', () => {
  assert.match(buildPlanOf(pkg({ '@sveltejs/kit': '^1.20.0' }), {}).install?.[0].at(-1) as string, /adapter-static@\^2/);
  assert.match(buildPlanOf(pkg({ '@sveltejs/kit': 'latest' }), {}).install?.[0].at(-1) as string, /adapter-static@\^3/);
});

test('a SvelteKit preview lists what a static build cannot run', () => {
  const files = {
    'src/routes/+page.svelte': '',
    'src/routes/blog/+page.server.ts': 'export const load = () => ({})',
    'src/routes/login/+page.server.ts': 'export const actions = {}',
    'src/routes/api/x/+server.ts': 'export const GET = () => new Response()',
    'src/routes/+layout.server.js': 'export const load = () => ({})'
  };

  const { notices } = buildPlanOf(pkg({ '@sveltejs/kit': '2' }), files);

  assert.equal(notices?.length, 1);
  assert.match(notices?.[0] as string, /server load/);
  assert.match(notices?.[0] as string, /form actions/);
  assert.match(notices?.[0] as string, /API routes/);
});

test('a SvelteKit app with no server code has no notice', () => {
  assert.deepEqual(buildPlanOf(pkg({ '@sveltejs/kit': '2' }), { 'src/routes/+page.svelte': '', 'src/routes/+page.ts': 'export const prerender = true' }).notices, []);
});

test('a Next app exports into out only with output export', () => {
  const next = pkg({ next: '15' });
  assert.equal(buildPlanOf(next, { 'next.config.mjs': "export default { output: 'export' }" }).outDir, 'out');
  assert.match(buildPlanOf(next, { 'next.config.js': 'module.exports = {}' }).error as string, /output: 'export'/);
});

test('an app without a build script or known framework is refused', () => {
  assert.match(buildPlanOf({ dependencies: { vite: '5' } }, {}).error as string, /build script/);
  assert.match(buildPlanOf(pkg({ webpack: '5' }), {}).error as string, /Vite, SvelteKit/);
});

test('the upload drops source maps and env files and strips map comments', () => {
  const files = {
    'index.html': 'hi',
    'assets/a.js': 'x()\n//# sourceMappingURL=a.js.map',
    'assets/a.css': 'b{}\n/*# sourceMappingURL=a.css.map */',
    'assets/a.js.map': '{}',
    '.env': 'SECRET=1',
    'sub/.env.local': 'SECRET=1'
  };

  assert.deepEqual(uploadOf(files), { 'index.html': 'hi', 'assets/a.js': 'x()\n', 'assets/a.css': 'b{}\n' });
});
