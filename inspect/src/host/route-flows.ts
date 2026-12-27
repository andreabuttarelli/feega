import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { ProjectFiles } from '../flow-map/files';
import { checksOf } from '../flow-map/state-detect';
import { pageOfFile, type PageLink, type PageRoute } from './page-route';
import { generatorFiles } from './route-examples';
import { flowRefsOf } from './route-links';
import { statesOf } from './route-states';

const LAYOUT_FILE = /(^|\/)(\+layout\.svelte|layout\.[jt]sx?)$/;
const ROOT = '.';

const firstFileOf = (files: string[], route: string): string | undefined => files.find((file) => pageOfFile(file)?.route === route);

function layoutsAbove(file: string, files: string[]): string[] {
  const layouts = new Set(files.filter((one) => LAYOUT_FILE.test(one)));
  const found: string[] = [];

  for (let dir = dirname(file); ; dir = dirname(dir)) {
    found.unshift(...[...layouts].filter((one) => dirname(one) === dir));
    if (dir === ROOT) {
      return found;
    }
  }
}

type Source = { file: string; text: string };

async function sourcesOfPage(appRoot: string, file: string, files: string[]): Promise<Source[]> {
  const names = [...layoutsAbove(file, files), ...generatorFiles(file)];

  return Promise.all(names.map(async (one) => ({ file: one, text: await readFile(join(appRoot, one), 'utf8').catch(() => '') })));
}

const isNext = (files: ProjectFiles) => /"next"\s*:/.test(files.read('package.json'));

function lazyFiles(appRoot: string, list: string[]): ProjectFiles {
  const texts = new Map<string, string>();
  const read = (file: string) => {
    if (!texts.has(file)) {
      let text = '';
      try {
        text = readFileSync(join(appRoot, file), 'utf8');
      } catch {}
      texts.set(file, text);
    }

    return texts.get(file)!;
  };

  return { list, read, mtimes: {} };
}

const refsOf = (sources: Source[]): PageLink[] => sources.flatMap(({ file, text }) => flowRefsOf(text).map((ref) => ({ ...ref, file })));

export async function withLinks(appRoot: string, files: string[], routes: PageRoute[]): Promise<PageRoute[]> {
  const project = lazyFiles(appRoot, files);
  const next = isNext(project);

  return Promise.all(
    routes.map(async (page) => {
      const file = firstFileOf(files, page.route);
      if (!file) {
        return page;
      }
      const sources = await sourcesOfPage(appRoot, file, files);
      const refs = refsOf(sources);
      const checks = checksOf(project, { file, server: [], next, guard: null });
      const states = statesOf(file, files, sources.map((source) => source.text).join('\n'), checks);

      return { ...page, file, ...(refs.length > 0 ? { links: [...new Set(refs.map((ref) => ref.to))], refs } : {}), ...(states.length > 0 ? { states } : {}) };
    })
  );
}
