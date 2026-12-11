import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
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

const refsOf = (sources: Source[]): PageLink[] => sources.flatMap(({ file, text }) => flowRefsOf(text).map((ref) => ({ ...ref, file })));

export async function withLinks(appRoot: string, files: string[], routes: PageRoute[]): Promise<PageRoute[]> {
  return Promise.all(
    routes.map(async (page) => {
      const file = firstFileOf(files, page.route);
      if (!file) {
        return page;
      }
      const sources = await sourcesOfPage(appRoot, file, files);
      const refs = refsOf(sources);
      const states = statesOf(file, files, sources.map((source) => source.text).join('\n'));

      return { ...page, file, ...(refs.length > 0 ? { links: [...new Set(refs.map((ref) => ref.to))], refs } : {}), ...(states.length > 0 ? { states } : {}) };
    })
  );
}
