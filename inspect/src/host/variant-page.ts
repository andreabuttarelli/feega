import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import type { FileChange } from '@feega/live-edit/files';
import { Layout, layoutOf } from '@feega/live-edit/library-insert';
import { applyPlan, listVariants, overridesOf, overrideOf, staleReason, VariantError, type Manifest } from '../../../packages/source-map/src/variants-store';
import { NEEDS_ROUTER, typedRoute } from './new-page';
import { pageOfFile } from './page-route';
import { listedFiles } from './project-routes';
import { SharedChoice } from './variant-choice';

export type ToPage = { ok: true; route: string; changes: FileChange[] } | { ok: false; reason: string };

export type ToPageAsk = { id: string; route: string; shared: SharedChoice };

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

type Pages = { source: RegExp; companions: string[]; target: (route: string) => string };

const SVELTE_PAGE = '+page.svelte';

const PAGES: Partial<Record<Layout, Pages>> = {
  [Layout.SvelteKit]: { source: /\+page\.svelte$/, companions: ['+page.ts', '+page.js', '+page.server.ts', '+page.server.js'], target: (route) => `src/routes/${route}/${SVELTE_PAGE}` },
  [Layout.Astro]: { source: /\.astro$/, companions: [], target: (route) => `src/pages/${route}.astro` }
};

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

async function sourceOf(root: string, manifest: Manifest, pages: Pages): Promise<string | null> {
  const files = await listedFiles(root);

  return files.find((file) => pages.source.test(file) && pageOfFile(file)?.route === manifest.routes[0]) ?? null;
}

export async function variantToPage(root: string, { id, route: typed, shared }: ToPageAsk): Promise<ToPage> {
  const manifest = (await listVariants(root)).find((m) => m.id === id);
  if (!manifest) {
    return refused(VariantError.Unknown);
  }

  const route = typedRoute(typed);
  if (!route) {
    return refused('type a route name, like pricing-b or blog/first');
  }

  const pages = PAGES[layoutOf(await diskOf(root, 'package.json')) as Layout];
  if (!pages) {
    return refused(NEEDS_ROUTER);
  }

  const plan = await applyPlan(root, id);
  if (!plan.ok) {
    return refused(staleReason(plan.conflicts));
  }

  const files = await listedFiles(root);
  if (files.some((file) => pageOfFile(file)?.route === `/${route}`)) {
    return refused(`/${route} already exists`);
  }

  const source = await sourceOf(root, manifest, pages);
  if (!source) {
    return refused(`no page found for ${manifest.routes[0]}`);
  }

  const target = pages.target(route);
  const folder = posix.dirname(source);
  const pageFiles = [source, ...pages.companions.map((name) => posix.join(folder, name))];
  const moved: Doc[] = [];
  for (const file of pageFiles) {
    const text = (await overrideOf(root, id, file)) ?? (await diskOf(root, file));
    if (text !== null) {
      moved.push({ from: file, to: file === source ? target : posix.join(posix.dirname(target), posix.basename(file)), text });
    }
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
      const imported = [...moved, ...copiedDocs].flatMap((doc) => importedFrom(doc.text, doc.from));
      if (!reaches(imported, file)) {
        continue;
      }
      copies.set(file, copyOf(file, suffix));
      copiedDocs.push({ from: file, to: copies.get(file)!, text: (await overrideOf(root, id, file)) ?? '' });
      grown = true;
    }
  }

  const changes: FileChange[] = [];
  for (const doc of [...moved, ...copiedDocs]) {
    if ((await diskOf(root, doc.to)) !== null) {
      return refused(`${doc.to} already exists`);
    }
    changes.push({ path: doc.to, before: '', after: rewritten(doc, copies) });
  }
  changes.push(...plan.changes.filter((change) => others.includes(change.path) && !copies.has(change.path)));

  return { ok: true, route: `/${route}`, changes };
}
