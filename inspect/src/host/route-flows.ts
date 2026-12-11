import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pageOfFile, type PageLink, type PageRoute } from './page-route';
import { generatorFiles } from './route-examples';
import { flowRefsOf } from './route-links';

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

async function refsOfFile(appRoot: string, file: string): Promise<PageLink[]> {
  const text = await readFile(join(appRoot, file), 'utf8').catch(() => '');

  return flowRefsOf(text).map((ref) => ({ ...ref, file }));
}

async function refsOfPage(appRoot: string, file: string, files: string[]): Promise<PageLink[]> {
  const sources = [...layoutsAbove(file, files), ...generatorFiles(file)];
  const found = await Promise.all(sources.map((one) => refsOfFile(appRoot, one)));

  return found.flat();
}

export async function withLinks(appRoot: string, files: string[], routes: PageRoute[]): Promise<PageRoute[]> {
  return Promise.all(
    routes.map(async (page) => {
      const file = firstFileOf(files, page.route);
      if (!file) {
        return page;
      }
      const refs = await refsOfPage(appRoot, file, files);
      if (refs.length === 0) {
        return { ...page, file };
      }

      return { ...page, file, links: [...new Set(refs.map((ref) => ref.to))], refs };
    })
  );
}
