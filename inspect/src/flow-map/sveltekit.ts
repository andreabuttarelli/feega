import { dirOf, pageSources, routeOfDir, type Endpoint, type Framework, type GuardFile } from './framework';
import { MapFramework, StateKind } from './types';

const ROUTES_DIR = /^(src\/)?routes\/?/;
const SERVER_FILE = /(^|\/)\+server\.[jt]s$/;
const SITEMAP_FILE = /(^|\/)sitemap\.xml$/;

const GUARD_FILES: { pattern: RegExp; scope: GuardFile['scope'] }[] = [
  { pattern: /(^|\/)\+layout\.server\.[jt]s$|(^|\/)\+layout\.[jt]s$/, scope: 'subtree' },
  { pattern: /(^|\/)\+page\.server\.[jt]s$|(^|\/)\+page\.[jt]s$/, scope: 'page' },
  { pattern: /(^|\/)hooks\.server\.[jt]s$/, scope: 'prefixes' }
];

export const svelteKit: Framework = {
  id: MapFramework.SvelteKit,
  pages: (files) =>
    pageSources({ ...files, list: files.list.filter((file) => !file.endsWith('.html')) }, {
      layout: /^\+layout\.svelte$/,
      server: /^\+(page|layout)(\.server)?\.[jt]s$/,
      conventions: [{ kind: StateKind.Error, name: /^\+error\.svelte$/ }]
    }),
  endpoints: (files): Endpoint[] =>
    files.list.filter((file) => SERVER_FILE.test(file)).flatMap((file) => {
      const route = routeOfDir(dirOf(file), ROUTES_DIR);

      return route === null ? [] : [{ route, file }];
    }),
  guardFiles: (files) =>
    files.list.flatMap((file) => {
      const rule = GUARD_FILES.find((one) => one.pattern.test(file));

      return rule ? [{ file, scope: rule.scope, dir: dirOf(file) }] : [];
    }),
  sitemapFiles: (files) => files.list.filter((file) => SITEMAP_FILE.test(file) || /(^|\/)sitemap\.xml\/\+server\.[jt]s$/.test(file))
};
