import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Level, VM_NODE_MAJOR, preflightOf, wasmSeedsOf } from './preflight';

const encoder = new TextEncoder();

const repo = (pkg: Record<string, unknown>, others: string[] = [], texts: Record<string, string> = {}) => ({
  'package.json': encoder.encode(JSON.stringify(pkg)),
  ...Object.fromEntries(others.map((path) => [path, new Uint8Array()])),
  ...Object.fromEntries(Object.entries(texts).map(([path, text]) => [path, encoder.encode(text)]))
});

const messagesOf = (files: ReturnType<typeof repo>) => preflightOf(files).map((finding) => finding.message);

test('a plain npm project has nothing to say', () => {
  assert.deepEqual(preflightOf(repo({ dependencies: { react: '^19' } }, ['package-lock.json'])), []);
});

test('a repo that is not a Node project has nothing to say', () => {
  assert.deepEqual(preflightOf({ 'index.html': new Uint8Array() }), []);
});

test('a pnpm lockfile alone tells the user Cloud installs with npm and ignores it', () => {
  const [finding] = preflightOf(repo({}, ['pnpm-lock.yaml']));

  assert.equal(finding.level, Level.Note);
  assert.ok(finding.message.includes('pnpm-lock.yaml'));
  assert.ok(finding.message.includes('npm'));
});

test('a bun-only repo is told apart from an npm one', () => {
  assert.ok(messagesOf(repo({}, ['bun.lock'])).some((message) => message.includes('bun.lock')));
  assert.ok(messagesOf(repo({}, ['bun.lockb'])).some((message) => message.includes('bun.lockb')));
});

test('a lockfile of another manager next to package-lock.json is not worth a word', () => {
  assert.deepEqual(preflightOf(repo({}, ['package-lock.json', 'yarn.lock'])), []);
});

test('the workspace: protocol is a warning, because npm cannot install it', () => {
  const findings = preflightOf(repo({ dependencies: { '@acme/ui': 'workspace:*' } }, ['package-lock.json']));

  assert.equal(findings.length, 1);
  assert.equal(findings[0].level, Level.Warning);
  assert.ok(findings[0].message.includes('@acme/ui'));
});

test('a catalog: reference left over is a warning, because npm cannot install it', () => {
  const findings = preflightOf(repo({ devDependencies: { vite: 'catalog:build' } }, ['package-lock.json']));

  assert.equal(findings.length, 1);
  assert.equal(findings[0].level, Level.Warning);
  assert.ok(findings[0].message.includes('catalog:'));
});

test('a workspaces monorepo says only the root is installed', () => {
  assert.ok(messagesOf(repo({ workspaces: ['apps/*'] }, ['package-lock.json'])).some((message) => message.includes('workspaces')));
  assert.ok(messagesOf(repo({}, ['package-lock.json', 'pnpm-workspace.yaml'])).some((message) => message.includes('workspaces')));
});

test('an engine newer than the VM is a warning', () => {
  const findings = preflightOf(repo({ engines: { node: `>=${VM_NODE_MAJOR + 2}` } }, ['package-lock.json']));

  assert.equal(findings[0].level, Level.Warning);
  assert.ok(findings[0].message.includes(String(VM_NODE_MAJOR + 2)));
});

test('an engine the VM satisfies is silent', () => {
  assert.deepEqual(preflightOf(repo({ engines: { node: '>=20.19.0' } }, ['package-lock.json'])), []);
});

test('.nvmrc is read as an engine', () => {
  const findings = preflightOf(repo({}, ['package-lock.json'], { '.nvmrc': `v${VM_NODE_MAJOR + 1}.0.0\n` }));

  assert.equal(findings[0].level, Level.Warning);
});

test('a dependency that cannot work in the browser VM is named with the reason', () => {
  const findings = preflightOf(repo({ dependencies: { pg: '^8', prisma: '^6' } }, ['package-lock.json']));

  assert.deepEqual(findings.map((finding) => finding.level), [Level.Warning, Level.Warning]);
  assert.ok(findings.some((finding) => finding.message.includes('pg')));
  assert.ok(findings.some((finding) => finding.message.includes('prisma')));
});

test('a script that calls bun is a warning, because the VM has no bun', () => {
  const findings = preflightOf(repo({ scripts: { dev: 'bun --bun vite' } }, ['package-lock.json']));

  assert.ok(findings.some((finding) => finding.level === Level.Warning && finding.message.includes('bun')));
});

test('a postinstall that generates code is a note, because Cloud installs without scripts', () => {
  const findings = preflightOf(repo({ scripts: { postinstall: 'prisma generate' } }, ['package-lock.json']));

  assert.ok(findings.some((finding) => finding.message.includes('prisma generate')));
});

test('a prepare that only installs git hooks is silent', () => {
  assert.deepEqual(preflightOf(repo({ scripts: { prepare: 'husky' } }, ['package-lock.json'])), []);
});

test('dependencies and devDependencies are both read', () => {
  assert.equal(preflightOf(repo({ devDependencies: { mongoose: '^8' } }, ['package-lock.json'])).length, 1);
});

test('wasm seeds name the folder and the spec for every installed package that has a row', () => {
  assert.deepEqual(wasmSeedsOf({ rolldown: '1.2.6', react: '19.0.0' }), [{ dir: '/tmp/rolldown-1.2.6', spec: '@rolldown/binding-wasm32-wasi@1.2.6' }]);
});

test('no wasm seed when none of the packages is installed', () => {
  assert.deepEqual(wasmSeedsOf({}), []);
});
