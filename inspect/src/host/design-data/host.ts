import { createHash } from 'node:crypto';
import { mkdir, readdir, realpath, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import type { ImportToken } from '@feega/live-edit/import-kinds';
import type { ImportedComponents, Download } from '../figma-components';
import type { FigmaApi } from '../figma-import';
import { withinLimits } from './limits';
import { applyDesign, type ApplyAsk, type ApplyDeps, type Applied } from './apply';
import { figmaData } from './figma';
import { findItem, outlineOf, treeOf } from './outline';
import { parsePen, pencilData, readPen } from './pencil';
import { penpotData } from './penpot';
import { shelvesOf } from './shelves';
import { DesignKind, DesignRefusal, type DesignData } from './types';

export enum DesignOp {
  Outline = 'outline',
  Tree = 'tree',
  Components = 'components',
  Tokens = 'tokens',
  Picture = 'picture',
  Apply = 'apply'
}

export type DesignRequest = ApplyAsk & { source?: DesignKind; file?: string; id?: string; depth?: number };

export type DesignReply = Record<string, unknown>;

export type DesignDeps = Omit<ApplyDeps, 'download'> & {
  root: () => string;
  kept: string;
  figma: () => FigmaApi | undefined;
  penpot: (url?: string) => Promise<unknown>;
  download: Download;
};

const MAX_PENS = 50;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const PEN = '.pen';
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', 'build', '.git', '.svelte-kit', '.next']);
const PEN_DEPTH = 4;
const HASH_LENGTH = 12;

const NEEDS_SOURCE = 'Give source: figma, penpot or pencil.';
const OUTSIDE = 'That path is outside the project.';
const NOT_PEN = 'Give the path of a .pen file.';
const NO_FIGMA = 'Figma is not available: sign in to Feega and connect Figma in Import a design.';
const NO_LINK = 'Give file: the link of the Figma file.';
const TOO_BIG = 'That file is over 20 MB.';

const within = (path: string, folder: string): boolean => path === folder || path.startsWith(`${folder}${sep}`);

const real = (path: string): Promise<string> => realpath(path).catch(() => path);

export async function penFiles(folder: string, depth = 0): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  const found: string[] = [];
  for (const entry of entries) {
    if (found.length >= MAX_PENS) {
      break;
    }
    if (entry.isFile() && entry.name.endsWith(PEN)) {
      found.push(join(folder, entry.name));
    }
    if (entry.isDirectory() && depth < PEN_DEPTH && !SKIPPED_FOLDERS.has(entry.name)) {
      found.push(...(await penFiles(join(folder, entry.name), depth + 1)));
    }
  }

  return found;
}

export function designImport(deps: DesignDeps) {
  const penPath = async (file: string): Promise<string> => {
    const path = await real(resolve(deps.root(), file));
    if (!within(path, await real(deps.root())) && !within(path, await real(deps.kept))) {
      throw new DesignRefusal(OUTSIDE);
    }
    if (!path.endsWith(PEN)) {
      throw new DesignRefusal(NOT_PEN);
    }

    return path;
  };

  async function keep(name: string, base64: string): Promise<string> {
    const bytes = Buffer.from(base64, 'base64');
    if (bytes.length > MAX_UPLOAD_BYTES) {
      throw new DesignRefusal(TOO_BIG);
    }
    parsePen(bytes.toString('utf8'));
    const folder = join(deps.kept, createHash('sha256').update(bytes).digest('hex').slice(0, HASH_LENGTH));
    const path = join(folder, `${basename(name, PEN)}${PEN}`);
    await mkdir(folder, { recursive: true });
    await writeFile(path, bytes);

    return path;
  }

  async function figma(link: string | undefined): Promise<DesignData> {
    const api = deps.figma();
    if (!api?.components) {
      throw new DesignRefusal(NO_FIGMA);
    }
    if (!link) {
      throw new DesignRefusal(NO_LINK);
    }
    const imported: ImportedComponents = await api.components(link);
    withinLimits(imported.file);
    let tokens: Promise<{ tokens: ImportToken[] }> | null = null;

    return figmaData({
      imported,
      tokens: async () => (await (tokens ??= api.tokens(link))).tokens,
      picture: async (id) => (await api.pictures?.(link, [id]))?.pictures[id] ?? null
    });
  }

  const OPENERS: Record<DesignKind, (file: string | undefined) => Promise<DesignData>> = {
    [DesignKind.Figma]: figma,
    [DesignKind.Penpot]: async (url) => penpotData(await deps.penpot(url)),
    [DesignKind.Pencil]: async (file) => {
      const path = await penPath(file!);

      return pencilData(await readPen(path), path, await real(deps.root()));
    }
  };

  async function open(source: DesignKind | undefined, file: string | undefined): Promise<DesignData> {
    const opener = source && OPENERS[source];
    if (!opener) {
      throw new DesignRefusal(NEEDS_SOURCE);
    }

    return opener(file);
  }

  async function outline(data: DesignData): Promise<DesignReply> {
    const components = data.components();
    const boards = (await shelvesOf(await deps.project(), deps.read)).map(({ layout }) => layout.title);

    return { file: data.name, items: outlineOf(data.items), components: components.length, tokens: (await data.tokens()).length, ...(boards.length && { boards }), ...(data.note && { note: data.note }) };
  }

  const itemIn = (data: DesignData, id: string | undefined) => {
    const item = id ? findItem(data.items, id) : null;
    if (!item) {
      throw new DesignRefusal(`${id ?? 'No id'} is not in this file. Take ids from the outline.`);
    }

    return item;
  };

  async function picture(data: DesignData, id: string | undefined): Promise<DesignReply> {
    const url = await data.picture(itemIn(data, id).id);
    const got = url ? await deps.download(url) : null;

    return got?.ok ? { png: got.bytes.toString('base64') } : { unavailable: `${data.kind} gives no picture here. Read the tree instead.` };
  }

  const OPS: Record<DesignOp, (data: DesignData, request: DesignRequest) => Promise<DesignReply>> = {
    [DesignOp.Outline]: (data) => outline(data),
    [DesignOp.Tree]: async (data, { id, depth }) => ({ ...treeOf(itemIn(data, id), depth) }),
    [DesignOp.Components]: async (data) => ({ components: data.components() }),
    [DesignOp.Tokens]: async (data) => ({ tokens: await data.tokens() }),
    [DesignOp.Picture]: (data, { id }) => picture(data, id),
    [DesignOp.Apply]: async (data, { items, tokens }): Promise<Applied> => applyDesign(data, { items, tokens }, deps)
  };

  async function run(op: DesignOp, request: DesignRequest): Promise<DesignReply> {
    if (!(op in OPS)) {
      return { error: `Unknown design action ${op}.` };
    }
    try {
      if (op === DesignOp.Outline && request.source === DesignKind.Pencil && !request.file) {
        return { files: (await penFiles(deps.root())).map((path) => relative(deps.root(), path)) };
      }

      return await OPS[op](await open(request.source, request.file), request);
    } catch (error) {
      return { error: (error as Error).message };
    }
  }

  return { run, keep };
}

export type DesignImport = ReturnType<typeof designImport>;
