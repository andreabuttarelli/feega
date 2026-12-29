import { Cannot, cannot } from './cannot';
import { documentOf } from './document';
import { Lib, checkSource, link, type Compilers, type Linked } from './modules';
import type { ReadFile } from './project';
import { compiled, projectStyles, type Tailwind } from './styles';

export enum Runtime {
  React = 'react',
  Svelte = 'svelte',
  Posts = 'posts'
}

export type Tools = Compilers & { tailwind: () => Promise<Tailwind>; runtime: (kind: Runtime) => Promise<string> };

export type Rendered = { ok: true; document: string } | { ok: false; reason: string };

const HTML_STYLE = 'body { font-family: system-ui, sans-serif; }';
const SHADER = 'data-feega-shader';
const FLAVORS: [RegExp, Lib | null][] = [
  [/\.svelte$/, Lib.Svelte],
  [/\.(tsx|jsx)$/, Lib.React],
  [/\.html$/, null]
];
const RUNTIMES: Record<Lib, Runtime> = { [Lib.React]: Runtime.React, [Lib.Svelte]: Runtime.Svelte };
const SCRIPTS = /<script\b/i;

const MOUNT: Record<Lib, (entry: string) => string> = {
  [Lib.React]: (entry) => `__feegaLibs['react-dom/client'].createRoot(document.getElementById('root')).render(__feegaLibs.react.createElement(require(${entry}).default));`,
  [Lib.Svelte]: (entry) => `__feegaLibs.svelte.mount(require(${entry}).default, { target: document.getElementById('root') });`
};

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
  ${MOUNT[lib](JSON.stringify(entry))}
})();`;
};

const POSTS_BOOT = "__feegaPosts(window, document.getElementById('root'));";

async function postsFor(text: string, tools: Tools): Promise<string[]> {
  return text.includes(SHADER) ? [await tools.runtime(Runtime.Posts), POSTS_BOOT] : [];
}

async function htmlDocument(source: string, tools: Tools): Promise<string> {
  checkSource(source, 'the frame');
  if (SCRIPTS.test(source)) {
    cannot('the frame has its own script');
  }

  return documentOf({ styles: [HTML_STYLE], body: source, scripts: await postsFor(source, tools) });
}

async function appDocument(file: string, source: string, lib: Lib, read: ReadFile, tools: Tools): Promise<string> {
  const global = await projectStyles(read);
  const linked = await link(file, source, read, tools);
  const styles = [await compiled(global, linked.sources, tools.tailwind), ...linked.styles];
  const boot = bootOf(linked, file, lib);

  return documentOf({ styles, body: '', scripts: [await tools.runtime(RUNTIMES[lib]), boot, ...(await postsFor(boot, tools))] });
}

export async function renderFrame(file: string, read: ReadFile, tools: Tools): Promise<Rendered> {
  try {
    const flavor = FLAVORS.find(([extension]) => extension.test(file)) ?? cannot(`${file} is not a frame this can draw`);
    const source = (await read(file)) ?? cannot(`missing frame ${file}`);
    const lib = flavor[1];

    return { ok: true, document: lib ? await appDocument(file, source, lib, read, tools) : await htmlDocument(source, tools) };
  } catch (error) {
    return { ok: false, reason: error instanceof Cannot ? error.message : `cannot compile: ${String((error as Error).message ?? error)}` };
  }
}
