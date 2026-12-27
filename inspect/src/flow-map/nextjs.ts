import { dirOf, pageSources, routeOfDir, type Endpoint, type Framework, type GuardFile } from './framework';
import { MapFramework, StateKind } from './types';

const APP_DIR = /^(src\/)?app\/?/;
const ROUTE_FILE = /(^|\/)route\.[jt]sx?$/;
const SITEMAP_FILE = /(^|\/)sitemap\.(xml|[jt]sx?)$/;

const GUARD_FILES: { pattern: RegExp; scope: GuardFile['scope'] }[] = [
  { pattern: /(^|\/)(middleware|proxy)\.[jt]s$/, scope: 'prefixes' },
  { pattern: /(^|\/)layout\.[jt]sx?$/, scope: 'subtree' },
  { pattern: /(^|\/)page\.[jt]sx?$/, scope: 'page' }
];

export const nextJs: Framework = {
  id: MapFramework.NextJs,
  pages: (files) =>
    pageSources(files, {
      layout: /^layout\.[jt]sx?$/,
      server: /^$/,
      conventions: [
        { kind: StateKind.Error, name: /^error\.[jt]sx?$/ },
        { kind: StateKind.Error, name: /^not-found\.[jt]sx?$/ }
      ]
    }),
  endpoints: (files): Endpoint[] =>
    files.list.filter((file) => ROUTE_FILE.test(file) && APP_DIR.test(file)).flatMap((file) => {
      const route = routeOfDir(dirOf(file), APP_DIR);

      return route === null ? [] : [{ route, file }];
    }),
  guardFiles: (files) =>
    files.list.flatMap((file) => {
      const rule = GUARD_FILES.find((one) => one.pattern.test(file));

      return rule ? [{ file, scope: rule.scope, dir: dirOf(file) }] : [];
    }),
  sitemapFiles: (files) => files.list.filter((file) => SITEMAP_FILE.test(file))
};
