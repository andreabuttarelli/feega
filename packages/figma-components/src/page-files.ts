import { renderPage } from './emit-page';
import type { Styling } from './emit-style';
import { Framework, indent, type ComponentRef, type EmittedFile, type Resolve } from './emit-shared';
import type { PageDoc } from './page-tree';
import { literal, pascal } from './safe';
import type { ProjectToken } from './tokens';

export enum Routing {
  SvelteKit = 'sveltekit',
  NextApp = 'next-app',
  Pages = 'pages'
}

export type PageTarget = { routing: Routing; framework: Framework; routesDir: string; componentDir: string; styling?: Styling };

export type PageOut = { route: string; files: EmittedFile[]; notes: string[] };

const ALIASES = ['@/', '$lib/', '~/'];
const LIB_ROOT = 'src/lib/';

const segments = (path: string) => path.split('/').filter((part) => part !== '' && part !== '.');

function joined(base: string, relative: string): string {
  const out = segments(base);
  for (const part of segments(relative)) {
    part === '..' ? out.pop() : out.push(part);
  }

  return out.join('/');
}

function between(from: string, to: string): string {
  const here = segments(from);
  const there = segments(to);
  let shared = 0;
  while (shared < here.length && shared < there.length && here[shared] === there[shared]) {
    shared++;
  }
  const up = here.slice(shared).map(() => '..');
  const down = there.slice(shared);

  return [...(up.length ? up : ['.']), ...down].join('/');
}

export function importPathOf(ref: ComponentRef, importerDir: string, target: PageTarget): string {
  if (ALIASES.some((alias) => ref.path.startsWith(alias))) {
    return ref.path;
  }
  const resolved = joined(target.componentDir, ref.path);

  return target.routing === Routing.SvelteKit && resolved.startsWith(LIB_ROOT) ? `$lib/${resolved.slice(LIB_ROOT.length)}` : between(importerDir, resolved);
}

const importLine = (ref: ComponentRef, path: string, framework: Framework) => (framework === Framework.React && ref.named ? `import { ${ref.name} } from '${path}';` : `import ${ref.name} from '${path}';`);

const prefixOf = (route: string, name: string) => `${route || name}-page`;

type Placement = { dir: string; page: string; css: string | null; stylesheet: string | null };

function placementOf(route: string, name: string, target: PageTarget, styled: boolean): Placement {
  const dir = target.routing === Routing.Pages ? target.routesDir : [target.routesDir, route].filter(Boolean).join('/');
  const ext = target.framework === Framework.React ? 'tsx' : 'svelte';
  if (target.routing === Routing.SvelteKit) {
    return { dir, page: `${dir}/+page.svelte`, css: null, stylesheet: null };
  }
  if (target.routing === Routing.NextApp) {
    return styled ? { dir, page: `${dir}/page.tsx`, css: `${dir}/page.css`, stylesheet: './page.css' } : { dir, page: `${dir}/page.tsx`, css: null, stylesheet: null };
  }
  const stem = pascal(name, 'Page');

  return target.framework === Framework.React && styled ? { dir, page: `${dir}/${stem}.tsx`, css: `${dir}/${route}.css`, stylesheet: `./${route}.css` } : { dir, page: `${dir}/${stem}.${ext}`, css: null, stylesheet: null };
}

function reactSource(name: string, markup: string[], imports: string[], stylesheet: string | null, withMetadata: boolean): string {
  const head = [...(stylesheet ? [`import '${stylesheet}';`] : []), ...imports];
  const metadata = withMetadata ? [`export const metadata = { title: ${literal(name)} };`, ''] : [];
  const lines = [...head, ...(head.length ? [''] : []), ...metadata, `export default function ${pascal(name, 'Page')}Page() {`, '  return (', ...indent(markup, 2), '  );', '}'];

  return `${lines.join('\n')}\n`;
}

function svelteSource(name: string, markup: string[], imports: string[], css: string, titled: boolean): string {
  const script = imports.length ? ['<script lang="ts">', ...indent(imports, 1), '</script>', ''] : [];
  const title = titled ? [`<svelte:head>`, `  <title>${name.replace(/[<>&{}]/g, '')}</title>`, '</svelte:head>', ''] : [];
  const style = css ? ['', '<style>', ...indent(css.trimEnd().split('\n'), 1), '</style>'] : [];

  return `${[...script, ...title, ...markup, ...style].join('\n')}\n`;
}

export function pageFiles(doc: PageDoc, route: string, target: PageTarget, resolve: Resolve, tokens: ProjectToken[]): PageOut {
  const rendered = renderPage(doc, target.framework, resolve, tokens, prefixOf(route, doc.slug), target.styling);
  const place = placementOf(route, doc.name, target, rendered.css !== '');
  const imports = rendered.imports.map((ref) => importLine(ref, importPathOf(ref, place.dir, target), target.framework));
  const files: EmittedFile[] = [];

  if (target.framework === Framework.React) {
    files.push({ path: place.page, content: reactSource(doc.name, rendered.markup, imports, place.stylesheet, target.routing === Routing.NextApp) });
    place.css && files.push({ path: place.css, content: rendered.css });
  } else {
    files.push({ path: place.page, content: svelteSource(doc.name, rendered.markup, imports, rendered.css, target.routing === Routing.SvelteKit) });
  }
  const notes = target.routing === Routing.Pages ? [...rendered.notes, `${doc.name}: add the page to your router, this project has no file routing`] : rendered.notes;

  return { route, files, notes };
}
