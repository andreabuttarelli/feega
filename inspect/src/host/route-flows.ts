import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pageOfFile, type PageRoute } from './page-route';
import { generatorFiles } from './route-examples';
import { flowLinksOf } from './route-links';

const firstFileOf = (files: string[], route: string): string | undefined => files.find((file) => pageOfFile(file)?.route === route);

async function linksOfPage(appRoot: string, file: string): Promise<string[]> {
  const found = await Promise.all(generatorFiles(file).map(async (one) => flowLinksOf(await readFile(join(appRoot, one), 'utf8').catch(() => ''))));

  return [...new Set(found.flat())];
}

export async function withLinks(appRoot: string, files: string[], routes: PageRoute[]): Promise<PageRoute[]> {
  return Promise.all(
    routes.map(async (page) => {
      const file = firstFileOf(files, page.route);
      if (!file) {
        return page;
      }
      const links = await linksOfPage(appRoot, file);

      return links.length > 0 ? { ...page, file, links } : { ...page, file };
    })
  );
}
