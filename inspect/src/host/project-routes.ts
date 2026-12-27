import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pageOfFile, Router, type PageRoute } from './page-route';
import { SKIPPED_DIRS } from './project-scan';
import { withSourced } from './route-examples';
import { withLinks } from './route-flows';

const ROUTE_DIRS = ['src/routes', 'routes', 'src/app', 'app', 'src/pages', 'pages', 'src/content/docs'];
const API_ROUTE = /^\/api(\/|$)/;
const HOME = '/';

const byRoute = (a: PageRoute, b: PageRoute) => {
  if (a.route === HOME || b.route === HOME) {
    return a.route === HOME ? -1 : 1;
  }
  return a.route < b.route ? -1 : 1;
};

export function routesOf(files: string[], router = Router.Web): PageRoute[] {
  const found = new Map<string, PageRoute>();
  for (const file of files) {
    const page = pageOfFile(file, router);
    if (!page || API_ROUTE.test(page.route)) {
      continue;
    }
    found.set(page.route, page);
  }
  return [...found.values()].sort(byRoute);
}

const skipped = (path: string) => path.split('/').some((part) => SKIPPED_DIRS.has(part));

const HTML_FILE = /\.html$/i;
const WHOLE_DOCUMENT = /<!doctype|<html[\s>]|<head[\s>]|<body[\s>]/i;

async function htmlFilesIn(dir: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(join(dir, prefix), { withFileTypes: true }).catch(() => []);
  const found = await Promise.all(
    entries.map(async (entry) => {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        return SKIPPED_DIRS.has(entry.name) || entry.name.startsWith('.') ? [] : htmlFilesIn(dir, path);
      }
      if (!entry.isFile() || !HTML_FILE.test(entry.name)) {
        return [];
      }

      return WHOLE_DOCUMENT.test(await readFile(join(dir, path), 'utf8').catch(() => '')) ? [path] : [];
    })
  );

  return found.flat();
}

export async function listedFiles(appRoot: string): Promise<string[]> {
  const listed = await Promise.all(
    ROUTE_DIRS.map(async (dir) => {
      const inside = await readdir(join(appRoot, dir), { recursive: true }).catch(() => []);
      return inside.filter((path) => !skipped(path)).map((path) => `${dir}/${path.split('\\').join('/')}`);
    })
  );
  const framework = listed.flat();

  return framework.length > 0 ? framework : htmlFilesIn(appRoot);
}

const EXPO_ROUTER = 'expo-router';
const EXPO_ROUTE_DIRS = ['src/app', 'app'];

async function routerOf(appRoot: string): Promise<Router> {
  const manifest = await readFile(join(appRoot, 'package.json'), 'utf8').catch(() => '{}');
  try {
    const { dependencies, devDependencies } = JSON.parse(manifest) as { dependencies?: object; devDependencies?: object };

    return EXPO_ROUTER in { ...dependencies, ...devDependencies } ? Router.Expo : Router.Web;
  } catch {
    return Router.Web;
  }
}

async function expoFiles(appRoot: string): Promise<string[]> {
  const files = await listedFiles(appRoot);
  const routeDir = EXPO_ROUTE_DIRS.find((dir) => files.some((file) => file.startsWith(`${dir}/`)));

  return files.filter((file) => file.startsWith(`${routeDir}/`));
}

const withFile = (files: string[]) => (page: PageRoute): PageRoute => ({ ...page, file: files.find((file) => pageOfFile(file, Router.Expo)?.route === page.route) });

async function expoRoutes(appRoot: string): Promise<PageRoute[]> {
  const files = await expoFiles(appRoot);

  return routesOf(files, Router.Expo).map(withFile(files));
}

export async function listRoutesFast(appRoot: string): Promise<PageRoute[]> {
  return (await routerOf(appRoot)) === Router.Expo ? expoRoutes(appRoot) : routesOf(await listedFiles(appRoot));
}

export async function listRoutes(appRoot: string): Promise<PageRoute[]> {
  if ((await routerOf(appRoot)) === Router.Expo) {
    return expoRoutes(appRoot);
  }
  const files = await listedFiles(appRoot);

  return withLinks(appRoot, files, await withSourced(appRoot, files, routesOf(files)));
}
