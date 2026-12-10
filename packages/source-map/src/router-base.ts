import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const ROUTER_PACKAGES = ['react-router-dom', 'react-router'];
const VIRTUAL_PREFIX = '\0feega-router-base:';
const NODE_MODULES = '/node_modules/';

export type RouterBaseOptions = { base: string; root: string };

function depsOf(root: string): string[] {
  try {
    const { dependencies, devDependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

    return Object.keys({ ...dependencies, ...devDependencies });
  } catch {
    return [];
  }
}

function wrapperOf(pkg: string, basename: string): string {
  return [
    `import { createElement } from 'react';`,
    `import { BrowserRouter as Real, createBrowserRouter as realCreate } from '${pkg}';`,
    `export * from '${pkg}';`,
    `const BASENAME = ${JSON.stringify(basename)};`,
    `export const BrowserRouter = (props) => createElement(Real, { basename: BASENAME, ...props });`,
    `export const createBrowserRouter = (routes, opts) => realCreate(routes, { basename: BASENAME, ...opts });`
  ].join('\n');
}

export function feegaRouterBase({ base, root }: RouterBaseOptions): Plugin {
  const wrapped = ROUTER_PACKAGES.filter((pkg) => depsOf(root).includes(pkg));
  const basename = base.replace(/\/+$/, '');

  return {
    name: 'feega-router-base',
    apply: 'serve',
    enforce: 'pre',

    async resolveId(source, importer, options) {
      if (importer?.startsWith(VIRTUAL_PREFIX)) {
        return this.resolve(source, join(root, 'index.html'), { ...options, skipSelf: true });
      }
      if (!wrapped.includes(source) || importer?.includes(NODE_MODULES) || basename === '') {
        return null;
      }

      return VIRTUAL_PREFIX + source;
    },

    load(id) {
      return id.startsWith(VIRTUAL_PREFIX) ? wrapperOf(id.slice(VIRTUAL_PREFIX.length), basename) : null;
    }
  };
}
