import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Kind, fillRoute, paramsOf, segmentsOf } from '../route-match';
import { importSpecs, moduleFile, scriptOf } from './module-scope';

const MAX_DEPTH = 3;
const SLUG_FIELD = /\b(?:id|slug)\s*:\s*(["'])([^"'\n]+)\1/g;
const VALUE_GROUP = 2;

type Module = { file: string; text: string };

async function modulesFrom(root: string, file: string, depth: number, seen: Set<string>): Promise<Module[]> {
  const text = await readFile(join(root, file), 'utf8').catch(() => null);
  if (text === null || seen.has(file)) {
    return [];
  }
  seen.add(file);
  const specs = depth >= MAX_DEPTH ? [] : importSpecs(scriptOf(file, text));
  const nested = specs.flatMap((spec) => moduleFile(root, file, spec) ?? []);
  const inner = await Promise.all(nested.map((next) => modulesFrom(root, next, depth + 1, seen)));

  return [{ file, text }, ...inner.flat()];
}

export async function dataPaths(root: string, route: string, files: string[]): Promise<string[]> {
  const [param] = paramsOf(route);
  if (!param) {
    return [];
  }
  const seen = new Set<string>();
  const sources = (await Promise.all(files.map((file) => modulesFrom(root, file, 0, seen)))).flat();
  const folder = segmentsOf(route).findLast((segment) => segment.kind === Kind.Static)?.name ?? '';
  const related = sources.filter(({ file }) => folder !== '' && file.includes(folder));
  const chosen = related.length > 0 ? related : sources;
  const paths = chosen.flatMap(({ text }) => [...text.matchAll(SLUG_FIELD)].map((match) => fillRoute(route, { [param.name]: match[VALUE_GROUP] })));

  return [...new Set(paths.filter((path): path is string => path !== null))];
}
