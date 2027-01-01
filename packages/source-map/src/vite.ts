import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { workspaceRootOf } from './workspace-root.ts';
import { MAPPED_EXTENSIONS, injectSource } from './inject.ts';
import { gateSource } from './state-gates.ts';
import { fsUrl, sourceId } from './source-id.ts';
import { PROVIDERS_QUERY } from './mount-page.ts';
import { isMountModule, mountRoutes } from './mount-routes.ts';
import { providersOf } from './providers-module.ts';
import { routeEntries } from './route-entries-endpoint.ts';
import { routeMatch } from './route-match-endpoint.ts';
import { withOwnStyles } from './own-styles.ts';
import { variantServing } from './variants-serve.ts';

const BRIDGE_PATH = fileURLToPath(new URL('./bridge.js', import.meta.url));
const VITE_CLIENT = /\/(?:vite\/dist|dist\/vite)\/client\/client\.mjs$/;
const MOUNT_RUNTIME_DIR = fileURLToPath(new URL('.', import.meta.url));
const PROVIDERS_SUFFIX = `?${PROVIDERS_QUERY}`;
const PASS_THROUGH = 'export function Providers({ children }) {\n  return children;\n}\n';
const BRIDGE_IMPORT = `import ${JSON.stringify(fsUrl(BRIDGE_PATH))};`;

const isOwnSource = (id: string) => !id.includes('?') && !id.includes('/node_modules/') && !id.startsWith('\0') && MAPPED_EXTENSIONS.some((ext) => id.endsWith(ext));

export enum Bridge {
  ViteClient = 'vite-client',
  Proxy = 'proxy'
}

export type SourceOptions = { bridge?: Bridge; root?: string };

export function feegaSource({ bridge = Bridge.ViteClient, root: projectRoot }: SourceOptions = {}): Plugin {
  let root = process.cwd();
  let mount: ReturnType<typeof mountRoutes> | null = null;
  let variants: ReturnType<typeof variantServing> | null = null;

  return {
    name: 'feega-source-map',
    apply: 'serve',
    enforce: 'pre',

    configResolved(config) {
      root = projectRoot ?? config.root;
    },

    config() {
      return { server: { fs: { allow: [workspaceRootOf(process.cwd()), dirname(BRIDGE_PATH)] } } };
    },

    configureServer(server) {
      server.middlewares.use((_request, response, next) => {
        response.setHeader('origin-agent-cluster', '?1');
        next();
      });
      mount = mountRoutes(server, { root: () => root, runtimeDir: MOUNT_RUNTIME_DIR });
      routeEntries(server, () => root);
      routeMatch(server, () => root);
      variants = variantServing(server, { root: () => root });
    },

    resolveId(source) {
      if (isMountModule(source)) {
        return source;
      }
      return source.endsWith(PROVIDERS_SUFFIX) ? join(root, source.slice(0, -PROVIDERS_SUFFIX.length)) + PROVIDERS_SUFFIX : null;
    },

    async load(id, options) {
      const served = await variants?.source(id);
      if (served) {
        const text = served.code ?? (await readFile(served.file, 'utf8').catch(() => null));
        const stamped = text === null ? null : injectSource(text, sourceId(root, served.file));
        const body = text === null ? null : (gateSource(stamped ?? text, served.file, { serverComponents: false }) ?? stamped ?? text);
        const styled = body === null || served.code === null ? body : withOwnStyles(body, served.file, root);
        const code = styled === null || !options?.ssr ? styled : await variants!.specifiers(styled, id, async (spec) => (await this.resolve(spec, served.file))?.id ?? null);

        return code === null ? null : { code, map: null };
      }
      if (isMountModule(id)) {
        return mount?.moduleFor(id) ?? null;
      }
      if (id.endsWith(PROVIDERS_SUFFIX)) {
        const code = await readFile(id.slice(0, -PROVIDERS_SUFFIX.length), 'utf8').catch(() => null);
        return (code && providersOf(code)) ?? PASS_THROUGH;
      }
      if (!isOwnSource(id)) {
        return null;
      }

      const code = await readFile(id, 'utf8').catch(() => null);
      const stamped = code === null ? null : injectSource(code, sourceId(root, id));
      const out = code === null ? null : (gateSource(stamped ?? code, id, { serverComponents: false }) ?? stamped);
      return out === null ? null : { code: out, map: null };
    },

    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        return injectSource(html, sourceId(root, ctx.filename)) ?? html;
      }
    },

    transform(code, id, options) {
      if (bridge === Bridge.Proxy || !VITE_CLIENT.test(id)) {
        return null;
      }
      return options?.ssr ? null : { code: `${code}\n${BRIDGE_IMPORT}\n`, map: null };
    }
  };
}

export { feegaRouterBase } from './router-base.ts';
