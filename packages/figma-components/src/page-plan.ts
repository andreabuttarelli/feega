import type { Styling } from './emit-style';
import type { EmittedFile, Framework, Resolve } from './emit-shared';
import type { FigmaFile, VariableNames } from './figma-file';
import type { ImageUrls } from './images';
import { pageFiles, type Routing } from './page-files';
import { readScreen } from './page-read';
import { slug } from './safe';
import { screensOf } from './screens';
import type { ProjectToken } from './tokens';

export enum ScreenMode {
  Page = 'page',
  Board = 'board',
  Skip = 'skip'
}

export type ScreenPick = { id: string; mode: ScreenMode; route?: string };

export type PageRequest = { picks: ScreenPick[]; routing: Routing; routesDir: string; taken: string[] };

export type PageResult = { screen: string; route: string; files: EmittedFile[]; warnings: string[] };

export type PageInput = { file: FigmaFile; variables: VariableNames; images: ImageUrls; tokens: ProjectToken[]; framework: Framework; componentDir: string; styling: Styling; resolve: Resolve; request: PageRequest };

export const ROOT_ROUTE = '/';

export const routeSlug = (text: string): string => (text.trim() === ROOT_ROUTE ? '' : slug(text, 'page'));

function freeRoute(base: string, taken: Set<string>, fallback: string): string {
  const stem = base || fallback;
  let route = base;
  for (let n = 2; taken.has(route); n++) {
    route = n === 2 && !base ? stem : `${stem}-${n}`;
  }
  taken.add(route);

  return route;
}

export function planPages({ file, variables, images, tokens, framework, componentDir, styling, resolve, request }: PageInput): PageResult[] {
  const taken = new Set(request.taken);
  const wanted = new Map(request.picks.filter((pick) => pick.mode === ScreenMode.Page).map((pick) => [pick.id, pick]));
  const target = { routing: request.routing, framework, routesDir: request.routesDir, componentDir, styling };

  return screensOf(file)
    .filter((screen) => wanted.has(screen.id))
    .map((screen) => {
      const doc = readScreen(file, screen, variables, images);
      const route = freeRoute(routeSlug(wanted.get(screen.id)!.route ?? screen.name), taken, slug(screen.name, 'page'));
      const out = pageFiles(doc, route, target, resolve, tokens);

      return { screen: screen.name, route, files: out.files, warnings: [...doc.warnings, ...out.notes] };
    });
}
