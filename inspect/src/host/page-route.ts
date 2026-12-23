import type { LinkKind } from './route-links';
import type { PageState } from './route-states';

type Convention = { pattern: RegExp; index: RegExp | null };

export type PageLink = { to: string; file: string; line: number; col: number; kind: LinkKind };

export type PageRoute = { route: string; dynamic: boolean; sourced?: string[]; finding?: boolean; file?: string; links?: string[]; refs?: PageLink[]; states?: PageState[] };

const CONVENTIONS: Convention[] = [
  { pattern: /^(?:src\/)?routes\/(.*?)\/?\+page\.svelte$/, index: null },
  { pattern: /^(?:src\/)?app\/(.*?)\/?page\.[jt]sx?$/, index: null },
  { pattern: /^(?:src\/|app\/)?pages\/(.*)\.(?:[jt]sx?|vue|astro|svelte)$/, index: /(^|\/)index$/ },
  { pattern: /^src\/content\/docs\/(.*)\.mdx?$/, index: /(^|\/)index$/ },
  { pattern: /^(?:public\/)?(?!(?:src\/)?(?:routes|app|pages)\/)(.*\.html)$/, index: /(^|\/)index\.html$/ }
];

const GROUP = /\([^/]*\)\/?/g;
const PRIVATE = /^_|\/_/;
const DYNAMIC = /\[/;
const ENDPOINT = /\.(txt|xml|json|csv)$/;

export enum Router {
  Web = 'web',
  Expo = 'expo'
}

const EXPO_FILE = /^(?:src\/)?app\/(.*?)(?:\.(?:web|ios|android|native))?\.[jt]sx?$/;
const EXPO_NOT_A_PAGE = /(^|\/)_layout$|\+/;
const EXPO_INDEX = /(^|\/)index$/;

function expoPageOfFile(file: string): PageRoute | null {
  const found = file.match(EXPO_FILE)?.[1];
  if (found === undefined || EXPO_NOT_A_PAGE.test(found)) {
    return null;
  }
  const path = found.replace(EXPO_INDEX, '').replace(GROUP, '').replace(/\/$/, '');

  return { route: `/${path}`, dynamic: DYNAMIC.test(path) };
}

function webPageOfFile(file: string): PageRoute | null {
  for (const { pattern, index } of CONVENTIONS) {
    const found = file.match(pattern);
    if (!found) {
      continue;
    }
    const path = (index ? found[1].replace(index, '') : found[1]).replace(GROUP, '').replace(/\/$/, '');
    return PRIVATE.test(path) || ENDPOINT.test(path) ? null : { route: `/${path}`, dynamic: DYNAMIC.test(path) };
  }
  return null;
}

const PAGE_OF_FILE: Record<Router, (file: string) => PageRoute | null> = {
  [Router.Web]: webPageOfFile,
  [Router.Expo]: expoPageOfFile
};

export const pageOfFile = (file: string, router = Router.Web): PageRoute | null => PAGE_OF_FILE[router](file);

export function routeOfFile(file: string): string | null {
  const page = pageOfFile(file);
  return page && !page.dynamic ? page.route : null;
}
