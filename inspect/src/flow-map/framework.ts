import { pageOfFile } from '../host/page-route';
import type { ProjectFiles } from './files';
import { MapFramework, StateKind } from './types';

export type Convention = { kind: StateKind; file: string };

export type PageSource = { route: string; dynamic: boolean; file: string; folder: string; layouts: string[]; server: string[]; conventions: Convention[] };

export type Endpoint = { route: string; file: string };

export type ScopeKind = 'subtree' | 'page' | 'prefixes';

export type GuardFile = { file: string; scope: ScopeKind; dir: string };

export interface Framework {
  id: MapFramework;
  pages(files: ProjectFiles): PageSource[];
  endpoints(files: ProjectFiles): Endpoint[];
  guardFiles(files: ProjectFiles): GuardFile[];
  sitemapFiles(files: ProjectFiles): string[];
}

const GROUP = /\([^/]*\)\/?/g;
const SKIPPED_SEGMENT = /(^|\/)(@|_)/;

export const dirOf = (file: string): string => (file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '.');

export function routeOfDir(dir: string, bases: RegExp): string | null {
  const found = dir.match(bases);
  if (!found) {
    return null;
  }
  const path = dir.slice(found[0].length).replace(GROUP, '').replace(/\/+$/, '');

  return SKIPPED_SEGMENT.test(path) ? null : `/${path}`;
}

export function ancestors(dir: string): string[] {
  const parts = dir === '.' ? [] : dir.split('/');

  return [...parts.map((_, i) => parts.slice(0, parts.length - i).join('/')), '.'].reverse();
}

export type Names = { layout: RegExp; server: RegExp; conventions: { kind: StateKind; name: RegExp }[] };

export function pageSources(files: ProjectFiles, names: Names): PageSource[] {
  const byDir = new Map<string, string[]>();
  for (const file of files.list) {
    byDir.set(dirOf(file), [...(byDir.get(dirOf(file)) ?? []), file]);
  }
  const inDir = (dir: string, pattern: RegExp) => (byDir.get(dir) ?? []).filter((one) => pattern.test(one.slice(one.lastIndexOf('/') + 1)));

  const pages: PageSource[] = [];
  for (const file of files.list) {
    const page = pageOfFile(file);
    if (!page) {
      continue;
    }
    const dir = dirOf(file);
    const chain = ancestors(dir);
    pages.push({
      route: page.route,
      dynamic: page.dynamic,
      file,
      folder: page.route === '/' ? '/' : `/${page.route.split('/')[1]}`,
      layouts: chain.flatMap((one) => inDir(one, names.layout)),
      server: [...inDir(dir, names.server).filter((x) => !/\+layout/.test(x)), ...chain.flatMap((one) => inDir(one, names.server).filter((x) => /\+layout/.test(x)))],
      conventions: names.conventions.flatMap(({ kind, name }) => chain.flatMap((one) => inDir(one, name)).map((one) => ({ kind, file: one })))
    });
  }

  return pages;
}

const SOURCE_PAGE = /(^|\/)(\+page\.svelte|page\.[jt]sx?)$/;

export const isPageFile = (file: string): boolean => SOURCE_PAGE.test(file);

export function frameworkIdOf(files: ProjectFiles): MapFramework {
  const manifest = files.read('package.json');
  if (files.list.some((file) => /(^|\/)\+page\.svelte$/.test(file))) {
    return MapFramework.SvelteKit;
  }
  const nextApp = files.list.some((file) => /^(src\/)?app\/(.*\/)?page\.[jt]sx?$/.test(file));
  if (nextApp && (manifest === '' || /"next"\s*:/.test(manifest))) {
    return MapFramework.NextJs;
  }

  return MapFramework.Other;
}
