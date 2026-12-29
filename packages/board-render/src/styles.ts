import postcss, { type Root } from 'postcss';
import { drawsFrames } from '../../boards/src/frame-flavor';
import { HEAD_FILES, headTagsOf } from '../../source-map/src/head-tags';
import { ROOT_LAYOUTS, styleImportsOf } from '../../source-map/src/layout-imports';
import { cannot } from './cannot';
import { dirOf, firstOf, hashOf, joinPath, type ReadFile } from './project';

export type Tailwind = { compile: (css: string, options: { base: string; loadStylesheet: (id: string, base: string) => Promise<{ content: string; base: string; path: string }> }) => Promise<{ build: (candidates: string[]) => string }>; stylesheet: string };

export type ModuleStyle = { css: string; classes: Record<string, string> };

const TAILWIND = 'tailwindcss';
const ASSET_URL = /url\((?!\s*["']?(?:data:|#))/;
const V3_DIRECTIVE = /@tailwind\s/;
const TAILWIND_EXTENSIONS = /@(?:plugin|config)\b/;
const APPLY = /@apply\b/;
const UNSUPPORTED_MODULE = /:global|\bcomposes\s*:/;
const CLASS_SELECTOR = /\.(-?[_a-zA-Z][\w-]*)/g;
const INLINE_STYLE = /^<style/i;
const ENTRY_SCRIPT = /<script\b[^>]*type=["']module["'][^>]*src=["']\/?([^"']+)["']/i;
const PROVIDER = /Provider\b/;
const POSTCSS_CONFIGS = ['postcss.config.js', 'postcss.config.cjs', 'postcss.config.mjs', 'postcss.config.ts'];
const TAILWIND_CONFIGS = ['tailwind.config.js', 'tailwind.config.cjs', 'tailwind.config.mjs', 'tailwind.config.ts'];
const TAILWIND_POSTCSS = '@tailwindcss/postcss';
const CANDIDATE_BREAK = /[\s"'`<>={}]+|class:/;
const VARIABLE = /--[\w-]+/g;

const candidatesIn = (source: string): string[] => [...source.split(CANDIDATE_BREAK), ...(source.match(VARIABLE) ?? [])];

export function checkCss(css: string, file: string): void {
  if (ASSET_URL.test(css)) {
    cannot(`${file} loads an asset`);
  }
  if (V3_DIRECTIVE.test(css) || TAILWIND_EXTENSIONS.test(css)) {
    cannot(`${file} needs a Tailwind build this cannot run`);
  }
}

export function moduleStyle(css: string, path: string): ModuleStyle {
  checkCss(css, path);
  if (UNSUPPORTED_MODULE.test(css) || APPLY.test(css)) {
    cannot(`${path} uses CSS module features this cannot run`);
  }

  const classes: Record<string, string> = {};
  const suffix = hashOf(path);
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    rule.selector = rule.selector.replace(CLASS_SELECTOR, (_all, name: string) => `.${(classes[name] = `${name}_${suffix}`)}`);
  });

  return { css: root.toString(), classes };
}

async function inlined(path: string, read: ReadFile, seen: Set<string>): Promise<Root> {
  const text = (await read(path)) ?? cannot(`missing stylesheet ${path}`);
  checkCss(text, path);
  seen.add(path);
  const root = postcss.parse(text);
  const imports: { at: postcss.AtRule; target: string }[] = [];
  root.walkAtRules('import', (at) => {
    const spec = at.params.replace(/^["']|["'].*$/g, '');
    if (spec === TAILWIND) {
      return;
    }
    if (!spec.startsWith('.')) {
      cannot(`${path} imports ${spec}`);
    }
    imports.push({ at, target: joinPath(dirOf(path), spec) });
  });
  for (const { at, target } of imports) {
    if (seen.has(target)) {
      at.remove();
      continue;
    }
    at.replaceWith((await inlined(target, read, seen)).nodes);
  }

  return root;
}

export async function compiled(css: string, sources: string[], tailwind: () => Promise<Tailwind>): Promise<string> {
  if (!css.includes(TAILWIND)) {
    if (APPLY.test(css)) {
      cannot('@apply without Tailwind');
    }

    return css;
  }

  const { compile, stylesheet } = await tailwind();
  const built = await compile(css, {
    base: '/',
    loadStylesheet: async (id) => (id === TAILWIND ? { content: stylesheet, base: '/', path: id } : cannot(`stylesheet ${id}`))
  });

  return built.build([...new Set(sources.flatMap(candidatesIn))].filter(Boolean));
}

async function checkProject(read: ReadFile): Promise<void> {
  const manifest = await read('package.json');
  if (manifest !== null && !drawsFrames(manifest)) {
    cannot('this framework builds frames its own way');
  }
  if (await firstOf(read, TAILWIND_CONFIGS)) {
    cannot('a Tailwind config file has to run');
  }
  const config = await firstOf(read, POSTCSS_CONFIGS);
  if (config && !config.text.includes(TAILWIND_POSTCSS)) {
    cannot(`${config.path} has to run`);
  }
  const entry = ENTRY_SCRIPT.exec((await read('index.html')) ?? '')?.[1];
  if (entry && PROVIDER.test((await read(entry)) ?? '')) {
    cannot('the app wraps frames in providers');
  }
}

async function headStyles(read: ReadFile): Promise<string[]> {
  const sources = await Promise.all(HEAD_FILES.map(read));
  const tags = sources.flatMap((source) => headTagsOf(source ?? ''));

  return tags.map((tag) => (INLINE_STYLE.test(tag) ? tag.replace(/^<style[^>]*>|<\/style>$/gi, '') : cannot('the app loads styles or fonts from a link')));
}

export async function projectStyles(read: ReadFile): Promise<string> {
  await checkProject(read);
  const parts = await headStyles(read);
  const seen = new Set<string>();
  for (const layout of ROOT_LAYOUTS) {
    for (const spec of styleImportsOf((await read(layout)) ?? '', layout)) {
      if (!spec.startsWith('/') || !spec.endsWith('.css')) {
        cannot(`the app styles come from ${spec}`);
      }
      parts.push((await inlined(spec.slice(1), read, seen)).toString());
    }
  }

  return parts.join('\n');
}
