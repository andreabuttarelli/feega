import { test } from 'vitest';
import assert from 'node:assert/strict';
import { withCatalogsResolved } from './pnpm-catalog';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const WORKSPACE = `packages:
  - docs

# versions shared by the repo
catalog:
  react: ^19.0.0
  '@types/node': "^22.0.0"

catalogs:
  build:
    vite: ^8.3.8 # the build tool
  legacy:
    vite: ^5.4.0
`;

const repo = (pkg: Record<string, unknown>, workspace: string | null = WORKSPACE) => ({
  'package.json': encoder.encode(JSON.stringify(pkg)),
  ...(workspace === null ? {} : { 'pnpm-workspace.yaml': encoder.encode(workspace) })
});

const packageOf = (files: Record<string, Uint8Array>) => JSON.parse(decoder.decode(files['package.json']));

test('catalog: takes the version from the default catalog', () => {
  const files = withCatalogsResolved(repo({ dependencies: { react: 'catalog:' }, devDependencies: { '@types/node': 'catalog:default' } }));

  assert.deepEqual(packageOf(files).dependencies, { react: '^19.0.0' });
  assert.deepEqual(packageOf(files).devDependencies, { '@types/node': '^22.0.0' });
});

test('catalog:name takes the version from the named catalog', () => {
  const files = withCatalogsResolved(repo({ devDependencies: { vite: 'catalog:build' } }));

  assert.deepEqual(packageOf(files).devDependencies, { vite: '^8.3.8' });
});

test('peer and optional dependencies are resolved too', () => {
  const files = withCatalogsResolved(repo({ peerDependencies: { react: 'catalog:' }, optionalDependencies: { react: 'catalog:' } }));

  assert.equal(packageOf(files).peerDependencies.react, '^19.0.0');
  assert.equal(packageOf(files).optionalDependencies.react, '^19.0.0');
});

test('a catalog entry that does not exist stays as written, for the preflight to name', () => {
  const files = withCatalogsResolved(repo({ dependencies: { missing: 'catalog:' } }));

  assert.deepEqual(packageOf(files).dependencies, { missing: 'catalog:' });
});

test('ranges that are not catalog references are untouched', () => {
  const pkg = { dependencies: { react: '^18', local: 'workspace:*' } };

  assert.deepEqual(packageOf(withCatalogsResolved(repo(pkg))), pkg);
});

test('without a workspace file the files come back as they were', () => {
  const files = repo({ dependencies: { react: 'catalog:' } }, null);

  assert.equal(withCatalogsResolved(files), files);
});

test('a package.json that is not JSON is left alone', () => {
  const files = { 'package.json': encoder.encode('{'), 'pnpm-workspace.yaml': encoder.encode(WORKSPACE) };

  assert.equal(withCatalogsResolved(files), files);
});

test('a workspace file with nothing to resolve leaves package.json byte for byte', () => {
  const files = repo({ dependencies: { react: '^18' } });

  assert.equal(withCatalogsResolved(files), files);
});
