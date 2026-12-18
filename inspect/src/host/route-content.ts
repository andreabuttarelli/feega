import { relative } from 'node:path';
import { Kind, fillRoute, segmentsOf } from '../route-match';
import { listFiles } from './project-scan';

const CONTENT_FILE = /\.(md|mdx|markdown)$/;
const INDEX_SUFFIX = /\/index$/;
const MAX_CONTENT_FILES = 2000;
const MULTI = new Set([Kind.CatchAll, Kind.OptionalCatchAll]);

const folderNames = (name: string) => new Set([name, `${name}s`, name.replace(/s$/, '')]);

export function contentPaths(route: string, files: string[]): string[] {
  const segments = segmentsOf(route);
  const param = segments.at(-1);
  const folder = segments.at(-2);
  if (!param || param.kind === Kind.Static || folder?.kind !== Kind.Static) {
    return [];
  }
  const names = folderNames(folder.name);
  const found: string[] = [];

  for (const file of files.filter((name) => CONTENT_FILE.test(name))) {
    const parts = file.replace(CONTENT_FILE, '').replace(INDEX_SUFFIX, '').split('/');
    const at = parts.findIndex((part) => names.has(part));
    const slug = at === -1 ? '' : parts.slice(at + 1).join('/');
    const path = slug === '' || (!MULTI.has(param.kind) && slug.includes('/')) ? null : fillRoute(route, { [param.name]: slug });
    if (path !== null) {
      found.push(path);
    }
  }

  return [...new Set(found)];
}

export async function contentFilesOf(appRoot: string): Promise<string[]> {
  const files = await listFiles(appRoot, CONTENT_FILE, MAX_CONTENT_FILES);

  return files.map((file) => relative(appRoot, file).split('\\').join('/'));
}
