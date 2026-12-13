import { routeOfPath } from '../routes';
import { Framework, type Writer } from './model';
import { astroPropsWriter } from './astro-props';
import { ASTRO_HEAD, astroHeadWriter, htmlWriter, nextPagesWriter, svelteWriter } from './dialects';
import { regionOf } from './tags';
import { nextAppWriter } from './next-app';
import { nuxtWriter } from './nuxt';

export type Rule = {
  framework: Framework;
  dependency: string | null;
  pageFor: (route: string, paths: string[]) => string | null;
  fallbacks: (page: string, paths: string[]) => string[];
  stacks: boolean;
  writerFor: (text: string) => Writer;
};

const JS = '(?:tsx|jsx|js|ts)';
const NUXT_PAGE = /^(?:app\/)?pages\/(.*)\.vue$/;

const dirOf = (path: string) => path.slice(0, path.lastIndexOf('/'));

const firstWith = (route: string, paths: string[], pattern: RegExp): string | null => paths.find((path) => pattern.test(path) && routeOfPath(path) === route) ?? null;

function nuxtRoute(path: string): string | null {
  const found = NUXT_PAGE.exec(path);
  if (!found || /\[|\]/.test(found[1])) {
    return null;
  }
  const route = `/${found[1]}`.replace(/\/index$/, '').replace(/\/+$/, '');

  return route || '/';
}

function layoutsUp(page: string, paths: string[], names: RegExp, rootName: string): string[] {
  const out: string[] = [];
  let dir = dirOf(page);
  while (dir !== '') {
    const layout = paths.find((path) => dirOf(path) === dir && names.test(path.slice(dir.length + 1)));
    layout && out.push(layout);
    dir = dir.split('/').pop() === rootName ? '' : dirOf(dir);
  }

  return out;
}

export const RULES: Rule[] = [
  {
    framework: Framework.NextApp,
    dependency: 'next',
    pageFor: (route, paths) => firstWith(route, paths, new RegExp(`^(?:src/)?app/(?:.*/)?page\\.${JS}$`)),
    fallbacks: (page, paths) => layoutsUp(page, paths, new RegExp(`^layout\\.${JS}$`), 'app'),
    stacks: false,
    writerFor: () => nextAppWriter
  },
  {
    framework: Framework.NextPages,
    dependency: 'next',
    pageFor: (route, paths) => firstWith(route, paths, new RegExp(`^(?:src/)?pages/(?!api/|_).*\\.${JS}$`)),
    fallbacks: (page, paths) => paths.filter((path) => new RegExp(`^(?:src/)?pages/_app\\.${JS}$`).test(path) && path !== page),
    stacks: false,
    writerFor: () => nextPagesWriter
  },
  {
    framework: Framework.SvelteKit,
    dependency: '@sveltejs/kit',
    pageFor: (route, paths) => firstWith(route, paths, /^(?:src\/)?routes\/(?:.*\/)?\+page\.svelte$/),
    fallbacks: (page, paths) => layoutsUp(page, paths, /^\+layout\.svelte$/, 'routes'),
    stacks: true,
    writerFor: () => svelteWriter
  },
  {
    framework: Framework.Astro,
    dependency: 'astro',
    pageFor: (route, paths) => firstWith(route, paths, /^(?:src\/)?pages\/.*\.astro$/),
    fallbacks: () => [],
    stacks: true,
    writerFor: (text) => (regionOf(text, ASTRO_HEAD) ? astroHeadWriter : astroPropsWriter)
  },
  {
    framework: Framework.Nuxt,
    dependency: 'nuxt',
    pageFor: (route, paths) => paths.find((path) => nuxtRoute(path) === route) ?? null,
    fallbacks: (_page, paths) => paths.filter((path) => /^(?:app\/)?(?:app\.vue|layouts\/default\.vue)$/.test(path)),
    stacks: false,
    writerFor: () => nuxtWriter
  },
  {
    framework: Framework.Html,
    dependency: null,
    pageFor: (route, paths) => firstWith(route, paths, /\.html?$/),
    fallbacks: () => [],
    stacks: true,
    writerFor: () => htmlWriter
  }
];
