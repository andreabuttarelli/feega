import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import type { FileChange } from '@feega/live-edit/files';
import { applyPlan, listVariants, overridesOf, overrideOf, staleReason, VariantError, type Manifest } from '../../../packages/source-map/src/variants-store';
import { Kind, matchRoute, type Segment } from '../route-match';
import { routeOf, typedRoute } from './new-page';
import { pageOfFile } from './page-route';
import { DynamicChoice, SharedChoice } from './variant-choice';
import { staticallyInlined } from './variant-dynamic';
import { findPage, isRefused, paramSegments, projectOf, routersOf, type Found, type Project } from './variant-routers';

export type ToPage = { ok: true; route: string; changes: FileChange[] } | { ok: false; reason: string };

export type ToPageAsk = { id: string; route: string; shared: SharedChoice; dynamic?: DynamicChoice };

export type PageShape = { files: string[]; pattern: string; params: string[]; value: boolean };

enum FileKind {
  Page = 'page',
  Component = 'component',
  Other = 'other'
}

enum Handling {
  Move = 'move',
  Copy = 'copy',
  InPlace = 'in place'
}

const HANDLING: Record<FileKind, Record<SharedChoice, Handling>> = {
  [FileKind.Page]: { [SharedChoice.Copy]: Handling.Move, [SharedChoice.Everywhere]: Handling.Move },
  [FileKind.Component]: { [SharedChoice.Copy]: Handling.Copy, [SharedChoice.Everywhere]: Handling.InPlace },
  [FileKind.Other]: { [SharedChoice.Copy]: Handling.InPlace, [SharedChoice.Everywhere]: Handling.InPlace }
};

const COMPONENT_EXTENSIONS = new Set(['.svelte', '.astro', '.vue', '.tsx', '.jsx']);

const kindOfShared = (file: string): FileKind => (COMPONENT_EXTENSIONS.has(posix.extname(file)) ? FileKind.Component : FileKind.Other);

const IMPORT = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])((?:\.{1,2}\/|\$lib\/)[^'"]*)\2/g;
const LIB_PREFIX = '$lib/';
const LIB_DIR = 'src/lib/';
const SUFFIX_NOISE = /[^a-zA-Z0-9]+/;

const withoutExtension = (file: string) => file.slice(0, file.length - posix.extname(file).length);

const specOf = (spec: string, from: string): string => (spec.startsWith(LIB_PREFIX) ? posix.join(LIB_DIR, spec.slice(LIB_PREFIX.length)) : posix.join(posix.dirname(from), spec));

const importedFrom = (text: string, from: string): string[] => [...text.matchAll(IMPORT)].map((found) => specOf(found[3], from));

const reaches = (imported: string[], file: string) => imported.some((path) => path === file || path === withoutExtension(file));

const suffixOf = (name: string) =>
  name
    .split(SUFFIX_NOISE)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');

const copyOf = (file: string, suffix: string) => `${withoutExtension(file)}${suffix}${posix.extname(file)}`;

type Doc = { from: string; to: string; text: string };

function rewritten(doc: Doc, copies: Map<string, string>): string {
  return doc.text.replace(IMPORT, (whole, lead: string, quote: string, spec: string) => {
    const resolved = specOf(spec, doc.from);
    const original = [...copies.keys()].find((file) => reaches([resolved], file));
    const kept = !original && !spec.startsWith('.');
    if (kept) {
      return whole;
    }

    const copy = original ? copies.get(original)! : resolved;
    const named = original && resolved !== original ? withoutExtension(copy) : copy;
    if (spec.startsWith(LIB_PREFIX)) {
      return `${lead}${quote}${LIB_PREFIX}${named.slice(LIB_DIR.length)}${quote}`;
    }

    const relative = posix.relative(posix.dirname(doc.to), named);

    return `${lead}${quote}${relative.startsWith('.') ? relative : `./${relative}`}${quote}`;
  });
}

const LOAD_FILE = /(^|\/)\+page(\.server)?\.[jt]s$/;

export const isPageFile = (file: string): boolean => pageOfFile(file) !== null || LOAD_FILE.test(file);

const refused = (reason: string): ToPage => ({ ok: false, reason });

const diskOf = (root: string, file: string) => readFile(`${root}/${file}`, 'utf8').catch(() => null);


const SOURCE_EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.svelte', '.vue', '.astro', '/index.ts', '/index.tsx', '/index.js', '/index.jsx'];
const ROUTE_READER = /\buseParams\b|\buseRoute\b|\$page\b|\bparams\b|\bAstro\.params\b/;
const TYPE_PLACEHOLDER = 'blog-b';
const UNSUPPORTED = 'Saving a variant as a page works in SvelteKit, Astro, Next.js, Nuxt, Gatsby, Remix, React Router and Vite apps that use react-router or vue-router';
const BRACKETED = /^\[.*\]$/;

const isPlain = (params: Segment[]) => params.every((segment) => segment.kind === Kind.Param);

const spelledParams = (params: Segment[]) => params.map((segment) => `[${segment.name}]`).join('/');

function typedPattern(typed: string, params: Segment[]): string | null {
  const parts = typed
    .trim()
    .split('/')
    .filter(Boolean)
    .map((part) => (BRACKETED.test(part) ? part : routeOf(part)));
  if (parts.length === 0 || parts.some((part) => !part || part.startsWith('_'))) {
    return null;
  }

  const pattern = `/${parts.join('/')}`;
  const found = paramSegments(pattern);
  const same = found.length === params.length && found.every((segment, at) => segment.kind === params[at].kind && segment.name === params[at].name);

  return same ? pattern : null;
}

async function readsRoute(project: Project, docs: Doc[]): Promise<boolean> {
  for (const doc of docs) {
    for (const path of importedFrom(doc.text, doc.from)) {
      for (const suffix of SOURCE_EXTENSIONS) {
        const text = await project.read(`${path}${suffix}`);
        if (text !== null && ROUTE_READER.test(text)) {
          return true;
        }
      }
    }
  }

  return false;
}

async function docsOf(root: string, id: string, files: string[]): Promise<Doc[]> {
  const docs: Doc[] = [];
  for (const file of files) {
    const text = (await overrideOf(root, id, file)) ?? (await diskOf(root, file));
    if (text !== null) {
      docs.push({ from: file, to: file, text });
    }
  }

  return docs;
}

async function inlined(project: Project, docs: Doc[], values: Record<string, string>): Promise<Doc[] | null> {
  const out: Doc[] = [];
  for (const doc of docs) {
    const text = staticallyInlined(doc.text, values);
    if (text === null) {
      return null;
    }
    out.push({ ...doc, text });
  }

  return (await readsRoute(project, docs)) ? null : out;
}

export async function pageShape(root: string, manifest: Manifest): Promise<PageShape> {
  const project = await projectOf(root);
  const found = await findPage(project, manifest.routes[0] ?? '/');
  if (!found || isRefused(found)) {
    return { files: [], pattern: manifest.routes[0] ?? '/', params: [], value: false };
  }

  const files = [found.source, ...found.siblings, ...found.wrappers];
  const params = paramSegments(found.pattern);
  const values = matchRoute(found.pattern, manifest.routes[0] ?? '/');
  const offered = params.length > 0 && isPlain(params) && values !== null && (await inlined(project, await docsOf(root, manifest.id, files), values)) !== null;

  return { files, pattern: found.pattern, params: params.map((segment) => segment.name), value: offered };
}

function wanted(typed: string, found: Found, dynamic: DynamicChoice): string | ToPage {
  const params = paramSegments(found.pattern);
  if (params.length > 0 && dynamic === DynamicChoice.Route) {
    const pattern = typedPattern(typed, params);

    return pattern ?? refused(`type a route with the same params, like ${TYPE_PLACEHOLDER}/${spelledParams(params)}`);
  }

  const route = typedRoute(typed);

  return route ? `/${route}` : refused('type a route name, like pricing-b or blog/first');
}

const isToPage = (value: string | ToPage): value is ToPage => typeof value !== 'string';

export async function variantToPage(root: string, { id, route: typed, shared, dynamic = DynamicChoice.Route }: ToPageAsk): Promise<ToPage> {
  const manifest = (await listVariants(root)).find((m) => m.id === id);
  if (!manifest) {
    return refused(VariantError.Unknown);
  }

  const project = await projectOf(root);
  if (routersOf(project.deps).length === 0) {
    return refused(UNSUPPORTED);
  }

  const path = manifest.routes[0] ?? '/';
  const found = await findPage(project, path);
  if (!found) {
    return refused(`no page found for ${path}`);
  }
  if (isRefused(found)) {
    return found;
  }

  const pattern = wanted(typed, found, dynamic);
  if (isToPage(pattern)) {
    return pattern;
  }

  const values = matchRoute(found.pattern, path);
  const params = paramSegments(found.pattern);
  const inlining = params.length > 0 && dynamic === DynamicChoice.Value;
  if (inlining && (!isPlain(params) || values === null)) {
    return refused('only a page with plain params like [slug] can be saved for one value: save it as a dynamic route');
  }

  const plan = await applyPlan(root, id);
  if (!plan.ok) {
    return refused(staleReason(plan.conflicts));
  }

  if (found.exists(pattern)) {
    return refused(`${pattern} already exists`);
  }

  const target = found.target(pattern);
  if (isRefused(target)) {
    return target;
  }

  const folder = posix.dirname(found.source);
  const nested = posix.dirname(target).startsWith(`${folder}/`);
  const pageFiles = [found.source, ...found.siblings, ...(nested ? [] : found.wrappers)];
  const moved: Doc[] = (await docsOf(root, id, pageFiles)).map((doc) => ({ ...doc, to: doc.from === found.source ? target : posix.join(posix.dirname(target), posix.basename(doc.from)) }));

  const settled = inlining ? await inlined(project, moved, values!) : moved;
  if (!settled) {
    return refused('this page reads its params in a way Feega cannot inline: save it as a dynamic route');
  }

  const overridden = await overridesOf(root, id);
  const others = overridden.filter((file) => !pageFiles.includes(file));
  const handlingOf = (file: string) => HANDLING[kindOfShared(file)][shared];
  const suffix = suffixOf(manifest.name) || suffixOf(manifest.id);
  const copies = new Map<string, string>();
  const copiedDocs: Doc[] = [];

  for (let grown = true; grown; ) {
    grown = false;
    for (const file of others.filter((f) => handlingOf(f) === Handling.Copy && !copies.has(f))) {
      const imported = [...settled, ...copiedDocs].flatMap((doc) => importedFrom(doc.text, doc.from));
      if (!reaches(imported, file)) {
        continue;
      }
      copies.set(file, copyOf(file, suffix));
      copiedDocs.push({ from: file, to: copies.get(file)!, text: (await overrideOf(root, id, file)) ?? '' });
      grown = true;
    }
  }

  const changes: FileChange[] = [];
  for (const doc of [...settled, ...copiedDocs]) {
    if ((await diskOf(root, doc.to)) !== null) {
      return refused(`${doc.to} already exists`);
    }
    changes.push({ path: doc.to, before: '', after: rewritten(doc, copies) });
  }
  changes.push(...plan.changes.filter((change) => others.includes(change.path) && !copies.has(change.path)));

  if (found.register) {
    const edit = await found.register(pattern, target, (file) => changes.find((change) => change.path === file)?.after ?? null);
    if (isRefused(edit)) {
      return edit;
    }
    const at = changes.findIndex((change) => change.path === edit.path);
    changes.splice(at < 0 ? changes.length : at, at < 0 ? 0 : 1, edit);
  }

  return { ok: true, route: pattern, changes };
}
