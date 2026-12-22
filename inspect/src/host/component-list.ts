import { readFile } from 'node:fs/promises';
import { posix, relative, sep } from 'node:path';
import { isEntry, isPage } from './entry-files';
import { nameOf } from './impact';
import { scanProject } from './project-scan';
import { componentNames } from './usages';
import { examplesOf, type ComponentExample } from './component-examples';
import { Scopes } from './module-scope';

export type ComponentRow = { name: string; file: string; folder: string; uses: number; examples: ComponentExample[] };

type Source = { path: string; text: string };

type Found = { name: string; file: string };

const MAX_SOURCES = 5000;
const ROOT_DIR = 'src';
const NOT_A_COMPONENT = /\.(test|spec|stories|config)\.[cm]?[jt]sx?$|(^|\/)__tests__\/|^(src\/)?App\.(jsx?|tsx?|vue|svelte)$/;
const RENDERS_MARKUP = /<[A-Za-z][\w.]*[\s/>]|createElement\(|jsxs?\(/;
const DEFAULT_NAME = 'default';

const posixOf = (path: string) => path.split(sep).join('/');

export function componentsOf(sources: Source[]): Found[] {
  return sources
    .filter(({ path }) => !isPage(path) && !isEntry(path) && !NOT_A_COMPONENT.test(path))
    .flatMap(({ path, text }) => {
      const names = componentNames(path, text);
      if (!names || (/\.[jt]sx?$/.test(path) && !RENDERS_MARKUP.test(text))) {
        return [];
      }
      return [...names].map((name) => ({ name: name === DEFAULT_NAME ? nameOf(path) : name, file: path }));
    });
}

export function folderOf(file: string): string {
  const dir = posix.dirname(file);
  const inside = dir === ROOT_DIR ? '' : dir.replace(new RegExp(`^${ROOT_DIR}/`), '');

  return inside === '.' ? '' : inside;
}

const byFolderThenName = (a: ComponentRow, b: ComponentRow) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name);

export type ComponentScan = { rows: ComponentRow[]; examplesOf: (row: ComponentRow) => Promise<ComponentExample[]> };

export async function scanComponents(appRoot: string, usersOf: (file: string) => Promise<string[]>): Promise<ComponentScan> {
  const scan = await scanProject(appRoot, MAX_SOURCES);
  const sources = await Promise.all(
    scan.sources.map(async (full) => {
      const path = posixOf(relative(appRoot, full));
      return { path, text: await readFile(full, 'utf8').catch(() => '') };
    })
  );
  const found = componentsOf(sources);
  const users = new Map<string, string[]>();
  for (const { file } of found) {
    users.set(file, users.get(file) ?? (await usersOf(file)));
  }
  const rows = found.map(({ name, file }) => ({ name, file, folder: folderOf(file), uses: users.get(file)?.length ?? 0, examples: [] as ComponentExample[] }));

  const scopes = new Scopes(appRoot);

  return { rows: rows.sort(byFolderThenName), examplesOf: (row) => examplesOf(appRoot, row.name, users.get(row.file) ?? [], scopes) };
}

export async function listComponents(appRoot: string, usersOf: (file: string) => Promise<string[]>): Promise<ComponentRow[]> {
  const { rows, examplesOf: examples } = await scanComponents(appRoot, usersOf);

  return Promise.all(rows.map(async (row) => ({ ...row, examples: await examples(row) })));
}
