import { AddPlace, lineCol } from '@feega/live-edit/add-node';
import type { FileChange, ReadFile } from '@feega/live-edit/files';
import { Layout, layoutOf, libraryInsert, type InsertItem } from '@feega/live-edit/library-insert';
import type { Catalog } from '../../../packages/library/src/catalog';
import { insertAskOf } from './library';
import type { ProItem, ProRefusal } from './pro-insert';

export type ProParts = (item: InsertItem) => Promise<ProItem>;

export type NewPageAsk = { route: string; item: string | null; catalog: Catalog | null; pro: ProParts };

type Refused = { ok: false; reason: string; refusal?: ProRefusal | null };

export type NewPageOut = { ok: true; route: string; changes: FileChange[] } | Refused;

type Shape = { file: (read: ReadFile, route: string) => Promise<string | null>; body: (title: string, inner: string) => string };

const DYNAMIC = /[[\](){}]/;
const NOT_ROUTE = /[^a-z0-9/_-]+/g;
const EDGE_SLASH = /^\/+|\/+$/g;
const DUPLICATE_SLASH = /\/{2,}/g;
const MAIN_OPEN = '<main>';
export const NEEDS_ROUTER = 'this project routes pages in a router config, which Feega does not edit yet: add the route there';

const heading = (title: string) => `<h1>${title}</h1>`;

const markup = (title: string, inner: string, indent: string) => `${indent}<main>\n${inner ? inner : `${indent}  ${heading(title)}`}\n${indent}</main>`;

const tsx = (title: string, inner: string) => `export default function Page() {\n  return (\n${markup(title, inner, '    ')}\n  );\n}\n`;

const svelte = (title: string, inner: string) => `${markup(title, inner, '')}\n`;

const astro = (title: string, inner: string) => `---\n---\n\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>${title}</title>\n  </head>\n  <body>\n${markup(title, inner, '    ')}\n  </body>\n</html>\n`;

const vue = (title: string, inner: string) => `<template>\n${markup(title, inner, '  ')}\n</template>\n`;

const nextDir = async (read: ReadFile) => {
  for (const base of ['app', 'src/app']) {
    const layouts = await Promise.all(['tsx', 'jsx', 'js'].map((ext) => read(`${base}/layout.${ext}`)));
    if (layouts.some((text) => text !== null)) {
      return base;
    }
  }
  return 'app';
};

const NEXT: Shape = {
  file: async (read, route) => `${await nextDir(read)}/${route}/page.${(await read('tsconfig.json')) === null ? 'jsx' : 'tsx'}`,
  body: tsx
};

const SHAPES: Partial<Record<Layout, Shape>> = {
  [Layout.Next]: NEXT,
  [Layout.SvelteKit]: { file: async (_read, route) => `src/routes/${route}/+page.svelte`, body: svelte },
  [Layout.Astro]: { file: async (_read, route) => `src/pages/${route}.astro`, body: astro },
  [Layout.Nuxt]: { file: async (read, route) => ((await read('pages/index.vue')) === null ? null : `pages/${route}.vue`), body: vue }
};

export const routeOf = (typed: string): string => typed.trim().toLowerCase().replace(/\s+/g, '-').replace(NOT_ROUTE, '').replace(DUPLICATE_SLASH, '/').replace(EDGE_SLASH, '');

export const typedRoute = (typed: string): string | null => {
  const route = routeOf(typed);
  return !route || DYNAMIC.test(typed) || route.split('/').some((part) => !part || part.startsWith('_')) ? null : route;
};

const titleOf = (route: string) => {
  const last = route.split('/').at(-1) ?? route;
  return last.charAt(0).toUpperCase() + last.slice(1).replace(/-/g, ' ');
};

const partsOf = (catalog: Catalog, id: string): string[] => {
  const parts = catalog.items.find((item) => item.id === id)?.parts ?? [];
  return parts.length ? parts : [id];
};

async function ready(catalog: Catalog, id: string, pro: ProParts): Promise<ProItem> {
  const ask = insertAskOf(catalog, id);
  if (!ask.ok) {
    return { ok: false, reason: ask.reason, refusal: null };
  }
  return ask.pro ? pro(ask.item) : { ok: true, item: ask.item };
}

async function filled(read: ReadFile, file: string, text: string, catalog: Catalog, id: string, pro: ProParts): Promise<{ ok: true; changes: FileChange[] } | Refused> {
  const written = new Map<string, FileChange>([[file, { path: file, before: '', after: text }]]);
  const staged: ReadFile = async (path) => written.get(path)?.after ?? read(path);

  for (const part of partsOf(catalog, id)) {
    const item = await ready(catalog, part, pro);
    if (!item.ok) {
      return item;
    }

    const page = written.get(file)!.after;
    const at = { file, ...lineCol(page, page.indexOf(MAIN_OPEN)) };
    const out = await libraryInsert(staged, at, AddPlace.Child, item.item, catalog.tokens);
    if (!out.ok) {
      return out;
    }

    for (const change of out.changes) {
      written.set(change.path, { ...change, before: written.get(change.path)?.before ?? change.before });
    }
  }

  return { ok: true, changes: [...written.values()] };
}

export async function newPage(read: ReadFile, { route: typed, item, catalog, pro }: NewPageAsk): Promise<NewPageOut> {
  const route = typedRoute(typed);
  if (!route) {
    return { ok: false, reason: 'type a route name, like about or blog/first' };
  }

  const layout = layoutOf(await read('package.json'));
  const shape = layout ? SHAPES[layout] : undefined;
  if (!shape) {
    return { ok: false, reason: NEEDS_ROUTER };
  }

  const file = await shape.file(read, route);
  if (!file) {
    return { ok: false, reason: 'this Nuxt project has no pages folder: add pages/index.vue first' };
  }
  if ((await read(file)) !== null) {
    return { ok: false, reason: `${file} already exists` };
  }

  const title = titleOf(route);
  if (item === null) {
    return { ok: true, route: `/${route}`, changes: [{ path: file, before: '', after: shape.body(title, '') }] };
  }
  if (!catalog) {
    return { ok: false, reason: 'the library is not available' };
  }

  const page = await filled(read, file, shape.body(title, '    '), catalog, item, pro);
  return page.ok ? { ok: true, route: `/${route}`, changes: page.changes } : page;
}
