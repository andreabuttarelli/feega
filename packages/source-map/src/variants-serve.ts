import { AsyncLocalStorage } from 'node:async_hooks';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, relative, sep } from 'node:path';
import type { ViteDevServer } from 'vite';
import { FILES_DIR, VARIANTS_DIR, overrideOf, overridesOf } from './variants-store.ts';

export const VARIANT_HEADER = 'x-feega-variant';
export const VARIANT_QUERY = 'feega-variant';

const FS_PREFIX = '/@fs';
const SKIPPED_PREFIXES = ['/@', '/node_modules/', '/__'];
const OWN_EXTENSIONS = /\.(svelte|vue|astro|[cm]?[jt]sx?|css|scss|sass|less|html|md|mdx|json)$/;
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"']+)\2/g;

const current = new AsyncLocalStorage<string>();

export const runInVariant = <T>(id: string, work: () => T): T => current.run(id, work);

export const variantInUse = (): string | undefined => current.getStore();

export function variantOfRequest(req: Pick<IncomingMessage, 'headers' | 'url'>): string | null {
  const header = req.headers[VARIANT_HEADER];
  const fromHeader = Array.isArray(header) ? header[0] : header;

  return fromHeader || new URL(req.url ?? '/', 'http://localhost').searchParams.get(VARIANT_QUERY);
}

export const suffixed = (url: string, id: string): string => {
  const [path, query = ''] = url.split('?');
  const params = new URLSearchParams(query);
  params.set(VARIANT_QUERY, id);

  return `${path}?${params}`;
};

export function variantIdOf(id: string): { file: string; variant: string } | null {
  const [file, query = ''] = id.split('?');
  const variant = new URLSearchParams(query).get(VARIANT_QUERY);

  return variant ? { file, variant } : null;
}

export const isOwnFile = (root: string, file: string) => !file.includes('/node_modules/') && !file.startsWith('\0') && OWN_EXTENSIONS.test(file) && !relative(root, file).startsWith('..');

type Served = { root: () => string };

export function variantServing(server: ViteDevServer, { root }: Served) {
  const overridden = async (id: string) => new Set(await overridesOf(root(), id).catch(() => [] as string[]));

  const fileOfUrl = (pathname: string): string | null => {
    const decoded = decodeURIComponent(pathname);
    if (SKIPPED_PREFIXES.some((prefix) => decoded.startsWith(prefix) && !decoded.startsWith(`${FS_PREFIX}/`))) {
      return null;
    }

    return decoded.startsWith(`${FS_PREFIX}/`) ? decoded.slice(FS_PREFIX.length) : join(server.config.root, decoded);
  };

  async function rewrite(req: IncomingMessage, id: string) {
    const [pathname] = (req.url ?? '/').split('?');
    const file = fileOfUrl(pathname);
    if (!file || !isOwnFile(root(), file)) {
      return;
    }
    if ((await overridden(id)).has(relative(root(), file).split(sep).join('/'))) {
      req.url = suffixed(req.url ?? '/', id);
    }
  }

  server.middlewares.use((req: IncomingMessage, _res: ServerResponse, next: (error?: unknown) => void) => {
    const id = variantOfRequest(req);
    if (!id) {
      next();
      return;
    }
    runInVariant(id, () => rewrite(req, id).then(() => next(), next));
  });

  const ssrLoad = server.ssrLoadModule.bind(server);
  server.ssrLoadModule = ((url: string, options?: Parameters<typeof ssrLoad>[1]) => {
    const id = variantInUse();
    const file = id ? fileOfUrl(url.split('?')[0]) : null;

    return ssrLoad(id && file && isOwnFile(root(), file) ? suffixed(url, id) : url, options);
  }) as typeof server.ssrLoadModule;

  const reload = (file: string) => {
    const [variant, area, ...rest] = relative(join(root(), VARIANTS_DIR), file).split(sep);
    if (!variant || area !== FILES_DIR || !rest.length) {
      return;
    }
    const real = join(root(), ...rest);
    const served = [...(server.moduleGraph.getModulesByFile(real) ?? [])].filter((mod) => variantIdOf(mod.id ?? '')?.variant === variant);
    if (!served.length) {
      server.ws.send({ type: 'full-reload', path: '*' });
      return;
    }
    served.forEach((mod) => void server.reloadModule(mod));
  };

  server.watcher.add(join(root(), VARIANTS_DIR));
  server.watcher.on('all', (_event, file) => reload(file));

  return {
    async source(id: string): Promise<{ file: string; code: string | null } | null> {
      const parsed = variantIdOf(id);
      if (!parsed) {
        return null;
      }
      const rel = relative(root(), parsed.file).split(sep).join('/');
      const override = await overrideOf(root(), parsed.variant, rel);

      return { file: parsed.file, code: override };
    },

    async specifiers(code: string, id: string, resolve: (spec: string) => Promise<string | null>): Promise<string> {
      const parsed = variantIdOf(id);
      const matches = [...code.matchAll(SPECIFIER)];
      if (!parsed || !matches.length) {
        return code;
      }
      const resolved = await Promise.all(matches.map((m) => resolve(m[3])));

      return matches.reduceRight((out, match, i) => {
        const target = resolved[i];
        if (!target || target.includes('?') || !isOwnFile(root(), target)) {
          return out;
        }
        const spec = suffixed(`/${relative(server.config.root, target.split('?')[0]).split(sep).join('/')}`, parsed.variant);
        const start = match.index! + match[0].lastIndexOf(match[3]);

        return `${out.slice(0, start)}${spec}${out.slice(start + match[3].length)}`;
      }, code);
    }
  };
}
