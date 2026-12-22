import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'svelte/compiler';
import ts from 'typescript';

const WEBVIEW = fileURLToPath(new URL('src/webview/', import.meta.url));
const UNDEFINED_NAME_CODES = new Set([2304, 2552, 18004]);

const components = readdirSync(WEBVIEW).filter((name) => name.endsWith('.svelte'));
const out = mkdtempSync(join(tmpdir(), 'feega-names-'));
const origin = new Map();

for (const name of components) {
  const source = readFileSync(join(WEBVIEW, name), 'utf8');
  const { js } = compile(source, { filename: name, generate: 'client', dev: false });
  const file = join(out, `${name}.js`);
  writeFileSync(file, js.code);
  origin.set(file, name);
}

const program = ts.createProgram([...origin.keys()], {
  allowJs: true,
  checkJs: true,
  noEmit: true,
  noResolve: true,
  skipLibCheck: true,
  lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'],
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext
});

const problems = [];

for (const file of origin.keys()) {
  const found = program.getSemanticDiagnostics(program.getSourceFile(file)).filter((one) => UNDEFINED_NAME_CODES.has(one.code));
  for (const one of found) {
    problems.push(`${origin.get(file)}: ${ts.flattenDiagnosticMessageText(one.messageText, ' ')}`);
  }
}

rmSync(out, { recursive: true, force: true });

if (problems.length > 0) {
  console.error(`Undefined names in components:\n${problems.join('\n')}`);
  process.exit(1);
}
