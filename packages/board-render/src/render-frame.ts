import { Cannot, cannot } from './cannot';
import { Lib, checkSource, link, type Compilers, type Linked } from './modules';
import type { ReadFile } from './project';
import { compiled, projectStyles, type Tailwind } from './styles';

export enum Runtime {
  React = 'react',
  Svelte = 'svelte'
}

export type Tools = Compilers & { tailwind: () => Promise<Tailwind>; runtime: (kind: Runtime) => Promise<string> };

export type Rendered = { ok: true; styles: string; script: string } | { ok: false; reason: string };

const HTML_STYLE = 'body { font-family: system-ui, sans-serif; }';
const SHADER = 'data-feega-shader';
const FLAVORS: [RegExp, Lib | null][] = [
  [/\.svelte$/, Lib.Svelte],
  [/\.(tsx|jsx)$/, Lib.React],
  [/\.html$/, null]
];
const RUNTIMES: Record<Lib, Runtime> = { [Lib.React]: Runtime.React, [Lib.Svelte]: Runtime.Svelte };
const SCRIPTS = /<script\b/i;

const MARKUP: Record<Lib, (entry: string) => string> = {
  [Lib.React]: (entry) => `__feegaLibs['react-dom/server'].renderToStaticMarkup(__feegaLibs.react.createElement(require(${entry}).default))`,
  [Lib.Svelte]: (entry) => `((out) => out.head + out.body)(__feegaLibs['svelte/server'].render(require(${entry}).default))`
};

const answerWith = (markup: string): string => `self.postMessage(${markup});`;

const bootOf = ({ modules }: Linked, entry: string, lib: Lib): string => {
  const defs = Object.entries(modules)
    .map(([path, { code, deps }]) => `${JSON.stringify(path)}: [${JSON.stringify(deps)}, function (exports, require, module) {\n${code}\n}]`)
    .join(',\n');

  return `(() => {
  const defs = {${defs}};
  const cache = {};
  const load = (path) => {
    if (cache[path]) { return cache[path].exports; }
    const [deps, run] = defs[path];
    const module = (cache[path] = { exports: {} });
    run(module.exports, (spec) => __feegaLibs[deps[spec]] ?? load(deps[spec]), module);
    return module.exports;
  };
  const require = load;
  ${answerWith(MARKUP[lib](JSON.stringify(entry)))}
})();`;
};

const checkShaders = (code: string): void => {
  if (code.includes(SHADER)) {
    cannot('the frame draws a shader');
  }
};

function htmlFrame(source: string): { styles: string; script: string } {
  checkSource(source, 'the frame');
  checkShaders(source);
  if (SCRIPTS.test(source)) {
    cannot('the frame has its own script');
  }

  return { styles: HTML_STYLE, script: answerWith(JSON.stringify(source)) };
}

async function appFrame(file: string, source: string, lib: Lib, read: ReadFile, tools: Tools): Promise<{ styles: string; script: string }> {
  const global = await projectStyles(read);
  const linked = await link(file, source, read, tools);
  const styles = [await compiled(global, linked.sources, tools.tailwind), ...linked.styles];
  const boot = bootOf(linked, file, lib);
  checkShaders(boot);

  return { styles: styles.join('\n'), script: `${await tools.runtime(RUNTIMES[lib])}\n${boot}` };
}

export async function renderFrame(file: string, read: ReadFile, tools: Tools): Promise<Rendered> {
  try {
    const flavor = FLAVORS.find(([extension]) => extension.test(file)) ?? cannot(`${file} is not a frame this can draw`);
    const source = (await read(file)) ?? cannot(`missing frame ${file}`);
    const lib = flavor[1];

    return { ok: true, ...(lib ? await appFrame(file, source, lib, read, tools) : htmlFrame(source)) };
  } catch (error) {
    return { ok: false, reason: error instanceof Cannot ? error.message : `cannot compile: ${String((error as Error).message ?? error)}` };
  }
}
