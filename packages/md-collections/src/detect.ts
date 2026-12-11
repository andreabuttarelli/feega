import { inferFields } from './infer';
import { baseOf, clean, dirOf, holderOf, isContentFile, join, livePaths, SAMPLE_FILES, staticPrefix, under } from './paths';
import { mergeLocales } from './locales';
import { routeTemplate } from './routes';
import { layerFields, objectFields } from './schemas';
import { callAfter, insideOf, propsOf, splitTop } from './source-text';
import { Tool, type Collection, type Field, type ProjectFiles } from './types';

type Found = { name: string; dir: string; fields: Field[]; schema: boolean };

type Rule = { tool: Tool; run: (files: ProjectFiles, live: string[]) => Promise<Found[]> };

const ASTRO_CONFIG = /(^|\/)src\/(content\.config|content\/config)\.(ts|js|mjs|mts)$/;
const LAYER_CONFIG = /(^|\/)contentlayer\.config\.(ts|js|mjs)$/;
const VELITE_CONFIG = /(^|\/)velite\.config\.(ts|js|mjs)$/;
const NUXT_CONFIG = /(^|\/)content\.config\.(ts|js|mjs)$/;
const PACKAGE = /(^|\/)package\.json$/;
const NUXT_PACKAGE = /"@nuxt\/content"/;
const MAX_PACKAGES = 10;
const FRONT_MATTER_SAMPLE = 3;
const DEFAULT_VELITE_ROOT = 'content';
const KNOWN_FOLDER = /^(posts?|blog|articles?|news|stories|essays|notes|changelog|updates|guides|tutorials|projects|case-studies|content|pages|docs)$/i;

const rootOf = (config: string, marker: RegExp): string => clean(config.replace(marker, ''));

const quoted = (text: string, key: string): string | null => new RegExp(`${key}\\s*:\\s*['"\`]([^'"\`]+)['"\`]`).exec(text)?.[1] ?? null;

const fieldsAfterSchema = (text: string): Field[] => {
  const at = text.indexOf('schema:');

  return at < 0 ? [] : objectFields(text.slice(at));
};

const astro: Rule = {
  tool: Tool.Astro,
  async run(files, live) {
    const out: Found[] = [];

    for (const config of live.filter((path) => ASTRO_CONFIG.test(path))) {
      const app = clean(config.replace(/src\/.*$/, ''));
      const text = await files.read(config);
      const exported = callAfter(text, /export\s+const\s+collections\s*=\s*\{/);
      const vars = splitTop(exported?.inner ?? '').map((part) => {
        const [name, variable] = part.split(':').map((one) => one.trim().replace(/^["']|["']$/g, ''));

        return { name, variable: variable ?? name };
      });

      for (const { name, variable } of vars) {
        const call = callAfter(text, new RegExp(`(?:const|let|var)\\s+${variable}\\s*=\\s*defineCollection\\(`));
        if (!call || /type:\s*['"]data['"]|loader:\s*file\(/.test(call.inner)) {
          continue;
        }
        const base = quoted(call.inner, 'base');
        out.push({ name, dir: join(app, base ? clean(base) : `src/content/${name}`), fields: fieldsAfterSchema(call.inner), schema: true });
      }
    }

    return out;
  }
};

const contentlayer: Rule = {
  tool: Tool.Contentlayer,
  async run(files, live) {
    const out: Found[] = [];

    for (const config of live.filter((path) => LAYER_CONFIG.test(path))) {
      const app = rootOf(config, /contentlayer\.config\.\w+$/);
      const text = await files.read(config);
      const contentDir = quoted(text, 'contentDirPath') ?? 'content';
      let from = 0;

      for (let call = callAfter(text, /defineDocumentType\(/, from); call; call = callAfter(text, /defineDocumentType\(/, from)) {
        from = call.open + call.inner.length + 1;
        const pattern = quoted(call.inner, 'filePathPattern');
        const at = call.inner.search(/fields\s*:\s*\{/);
        const fields = at < 0 ? [] : layerFields(insideOf(call.inner, call.inner.indexOf('{', at)) ?? '');
        out.push({ name: quoted(call.inner, 'name') ?? 'documents', dir: join(app, contentDir, pattern ? staticPrefix(pattern) : ''), fields, schema: true });
      }
    }

    return out;
  }
};

const velite: Rule = {
  tool: Tool.Velite,
  async run(files, live) {
    const out: Found[] = [];

    for (const config of live.filter((path) => VELITE_CONFIG.test(path))) {
      const app = rootOf(config, /velite\.config\.\w+$/);
      const text = await files.read(config);
      const root = quoted(text, 'root') ?? DEFAULT_VELITE_ROOT;
      const block = callAfter(text, /collections\s*:\s*\{/);

      for (const [name, value] of propsOf(block?.inner ?? '')) {
        const pattern = quoted(value, 'pattern');
        out.push({ name, dir: join(app, root, pattern ? staticPrefix(pattern) : ''), fields: fieldsAfterSchema(value), schema: true });
      }
    }

    return out;
  }
};

const nuxt: Rule = {
  tool: Tool.Nuxt,
  async run(files, live) {
    const apps: string[] = [];

    for (const path of live.filter((one) => PACKAGE.test(one)).slice(0, MAX_PACKAGES)) {
      NUXT_PACKAGE.test(await files.read(path)) && apps.push(rootOf(path, /package\.json$/));
    }

    const out: Found[] = [];
    for (const app of apps) {
      const config = live.find((path) => NUXT_CONFIG.test(path) && dirOf(path) === app);
      const declared = new Map<string, Found>();
      const text = config ? await files.read(config) : '';

      for (const found of text.matchAll(/(\w+)\s*:\s*defineCollection\(/g)) {
        const call = callAfter(text, /defineCollection\(/, found.index);
        const source = call ? (quoted(call.inner, 'source') ?? quoted(call.inner, 'include')) : null;
        if (call && source) {
          declared.set(found[1], { name: found[1], dir: join(app, 'content', staticPrefix(source)), fields: fieldsAfterSchema(call.inner), schema: true });
        }
      }

      const folders = new Set(live.filter((path) => isContentFile(path) && under(join(app, 'content'), path) && path !== join(app, 'content', baseOf(path))).map((path) => path.slice(join(app, 'content').length + 1).split('/')[0]));
      folders.forEach((folder) => declared.has(folder) || declared.set(folder, { name: folder, dir: join(app, 'content', folder), fields: [], schema: false }));
      out.push(...declared.values());
    }

    return out;
  }
};

const plain: Rule = {
  tool: Tool.Plain,
  async run(files, live) {
    const holders = new Map<string, string[]>();
    for (const path of live.filter(isContentFile)) {
      holders.set(holderOf(path), [...(holders.get(holderOf(path)) ?? []), path]);
    }

    const out: Found[] = [];
    for (const [dir, members] of [...holders].sort((a, b) => a[0].length - b[0].length)) {
      const name = baseOf(dir);
      const covered = out.some((one) => under(one.dir, dir));
      if (!dir || covered || (members.length < 2 && !KNOWN_FOLDER.test(name))) {
        continue;
      }
      const heads = await Promise.all(members.slice(0, FRONT_MATTER_SAMPLE).map(async (path) => (await files.read(path)).startsWith('---')));
      heads.some(Boolean) && out.push({ name, dir, fields: [], schema: false });
    }

    return out;
  }
};

export const RULES: Rule[] = [astro, contentlayer, velite, nuxt, plain];

const FALLBACK_ROUTE: Partial<Record<Tool, (name: string) => string>> = { [Tool.Nuxt]: (name) => `/${name}/{slug}` };

async function withFields(files: ProjectFiles, live: string[], found: Found): Promise<Field[]> {
  if (found.fields.length > 0) {
    return found.fields;
  }
  const members = live.filter((path) => isContentFile(path) && under(found.dir, path)).slice(0, SAMPLE_FILES);

  return inferFields(await Promise.all(members.map((path) => files.read(path))));
}

export async function detectCollections(files: ProjectFiles): Promise<Collection[]> {
  const live = livePaths(files.paths);
  const taken = new Set<string>();
  const out: Collection[] = [];

  for (const rule of RULES) {
    const found = (await rule.run(files, live)).filter((one) => !taken.has(one.dir)).sort((a, b) => a.name.localeCompare(b.name));

    for (const one of found) {
      const hasFiles = live.some((path) => isContentFile(path) && under(one.dir, path));
      if (!hasFiles && !one.schema) {
        continue;
      }
      taken.add(one.dir);
      const route = routeTemplate(live, one.name, one.dir) ?? FALLBACK_ROUTE[rule.tool]?.(one.name) ?? null;
      out.push({ id: one.dir, name: one.name, tool: rule.tool, dir: one.dir, fields: await withFields(files, live, one), route, schema: one.schema, locales: [] });
    }
  }

  return mergeLocales(out);
}
