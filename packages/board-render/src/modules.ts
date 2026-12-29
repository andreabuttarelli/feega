import type * as TypeScript from 'typescript';
import type { compile as SvelteCompile } from 'svelte/compiler';
import { cannot } from './cannot';
import { dirOf, firstOf, joinPath, type ReadFile } from './project';
import { checkCss, moduleStyle } from './styles';

export type Compilers = { typescript: () => Promise<typeof TypeScript>; svelte: () => Promise<typeof SvelteCompile> };

export type Linked = { modules: Record<string, { code: string; deps: Record<string, string> }>; styles: string[]; sources: string[]; libs: Set<string> };

export enum Lib {
  React = 'react',
  Svelte = 'svelte'
}

const LIBS: Record<string, Lib> = {
  react: Lib.React,
  'react/jsx-runtime': Lib.React,
  'react-dom/client': Lib.React,
  svelte: Lib.Svelte,
  'svelte/internal/client': Lib.Svelte,
  'svelte/internal/disclose-version': Lib.Svelte,
  'svelte/internal/flags/legacy': Lib.Svelte
};

const EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.svelte', '/index.tsx', '/index.ts', '/index.js'];
const KNOWN = /\.(tsx|ts|jsx|js|svelte|json|css)$/;
const ALIASES: [string, string][] = [['$lib/', 'src/lib/']];
const NETWORK = /\b(?:fetch|sendBeacon)\s*\(|\blocation\s*(?:=[^=]|\.(?:href\s*=|assign|replace))|\bwindow\.open\b|\b(?:XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection)\b|\bimport\s*\(/;
const ASSET = /\b(?:src|srcset|poster)\s*=\s*["'`](?!data:)|url\((?!\s*["']?(?:data:|#))/;
const META = /\bimport\.meta\b/;
const CSS = /\.css$/;
const CSS_MODULE = /\.module\.css$/;
const SVELTE = /\.svelte$/;
const JSON_FILE = /\.json$/;
const PREPROCESSED = /<style[^>]*\blang=/;

export function checkSource(code: string, path: string): void {
  if (NETWORK.test(code)) {
    cannot(`${path} uses the network`);
  }
  if (ASSET.test(code)) {
    cannot(`${path} loads an asset`);
  }
  if (META.test(code)) {
    cannot(`${path} reads import.meta`);
  }
}

async function svelteToJs(code: string, path: string, compilers: Compilers): Promise<string> {
  if (PREPROCESSED.test(code) || code.includes('@apply')) {
    cannot(`${path} needs a style preprocessor`);
  }
  const compile = await compilers.svelte();

  return compile(code, { filename: path, css: 'injected', generate: 'client', discloseVersion: false }).js.code;
}

async function commonJs(code: string, path: string, compilers: Compilers): Promise<string> {
  const ts = await compilers.typescript();
  const source = SVELTE.test(path) ? await svelteToJs(code, path, compilers) : code;
  const fileName = SVELTE.test(path) ? `${path}.js` : path;
  const { outputText, diagnostics } = ts.transpileModule(source, {
    fileName,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, allowJs: true }
  });
  if (diagnostics?.length) {
    cannot(`${path} does not compile: ${ts.flattenDiagnosticMessageText(diagnostics[0].messageText, ' ')}`);
  }

  return outputText;
}

const candidatesOf = (base: string): string[] => (KNOWN.test(base) ? [base] : EXTENSIONS.map((extension) => `${base}${extension}`));

function baseOf(spec: string, from: string): string | null {
  if (spec.startsWith('.')) {
    return joinPath(dirOf(from), spec);
  }
  const alias = ALIASES.find(([prefix]) => spec.startsWith(prefix));

  return alias ? alias[1] + spec.slice(alias[0].length) : null;
}

export async function link(entry: string, source: string, read: ReadFile, compilers: Compilers): Promise<Linked> {
  const linked: Linked = { modules: {}, styles: [], sources: [], libs: new Set() };
  const ts = await compilers.typescript();

  async function visit(path: string, text: string): Promise<void> {
    if (linked.modules[path]) {
      return;
    }
    const module: Linked['modules'][string] = { code: '', deps: {} };
    linked.modules[path] = module;
    linked.sources.push(text);
    if (CSS.test(path)) {
      const scoped = CSS_MODULE.test(path) ? moduleStyle(text, path) : null;
      checkCss(text, path);
      linked.styles.push(scoped?.css ?? text);
      module.code = `exports.__esModule = true;\nexports.default = ${JSON.stringify(scoped?.classes ?? {})};`;
      return;
    }
    if (JSON_FILE.test(path)) {
      module.code = `module.exports = ${JSON.stringify(JSON.parse(text))};`;
      return;
    }
    checkSource(text, path);
    module.code = await commonJs(text, path, compilers);
    for (const { fileName: spec } of ts.preProcessFile(module.code, true, true).importedFiles) {
      const lib = LIBS[spec];
      if (lib) {
        linked.libs.add(lib);
        module.deps[spec] = spec;
        continue;
      }
      const base = baseOf(spec, path) ?? cannot(`${path} imports ${spec}`);
      const found = (await firstOf(read, candidatesOf(base))) ?? cannot(`${path} imports ${spec}, which is not a file this can read`);
      module.deps[spec] = found.path;
      await visit(found.path, found.text);
    }
  }

  await visit(entry, source);

  return linked;
}
