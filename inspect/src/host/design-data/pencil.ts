import { nestedIn, withinLimits } from './limits';
import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Kind, type ImportToken } from '@feega/live-edit/import-kinds';
import { kindOfName, projectNameOf } from '@feega/live-edit/token-names';
import { colourOf } from '@feega/live-edit/token-colour';
import type { BoxNode, DesignComponent } from '@feega/figma-components/tree';
import { DesignTool } from '../design-tool';
import type { Download } from '../figma-components';
import { pictureExtension } from '../figma-paste/picture-kind';
import { nodeOf } from '../design-paste/drawn-tree';
import { pencilScene, type ImageUrlOf } from '../pencil-paste/pencil-scene';
import { boxed, drawnScreen } from './drawn';
import { findItem } from './outline';
import { DesignKind, DesignRefusal, type DesignData, type DesignItem, type ScreenAsk } from './types';

type Json = Record<string, unknown>;

export const UNREADABLE_PEN = 'This .pen file cannot be read: it is not plain JSON. It may be encrypted or damaged. Open it in Pencil and save a copy Feega can read.';

const MAX_PEN_BYTES = 20 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_DEPTH = 24;
const IMAGE_SCHEME = 'pen:';
const HASH_LENGTH = 16;
const LINE_HEIGHT = 1.2;
const DEFAULT_FONT_SIZE = 14;
const CHAR_WIDTH = 0.55;
const FOLDER = 'pencil';
const NUMBER_IN_SIZING = /\(\s*(\d+(?:\.\d+)?)\s*\)/;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectOf = (value: unknown): Json => (isObject(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const numberOf = (value: unknown): number => (typeof value === 'number' ? value : 0);

const childrenOf = (node: Json): Json[] => listOf(node.children).filter(isObject);

const declaredSize = (value: unknown): number | null => {
  if (typeof value === 'number') {
    return value;
  }
  const inside = NUMBER_IN_SIZING.exec(textOf(value))?.[1];

  return inside ? Number(inside) : null;
};

const paddingOf = (value: unknown, side: 0 | 1): number => {
  const sides = Array.isArray(value) ? value.map(numberOf) : [numberOf(value)];
  if (sides.length === 4) {
    return side === 0 ? sides[1]! + sides[3]! : sides[0]! + sides[2]!;
  }

  return 2 * (sides[side] ?? sides[0] ?? 0);
};

function textExtent(node: Json, side: 'width' | 'height'): number {
  const size = numberOf(node.fontSize) || DEFAULT_FONT_SIZE;
  const lines = textOf(node.content).split('\n');

  return side === 'width' ? Math.max(...lines.map((line) => line.length)) * size * CHAR_WIDTH : lines.length * size * (numberOf(node.lineHeight) || LINE_HEIGHT);
}

function extentOf(node: Json, side: 'width' | 'height', depth = 0): number | null {
  const declared = declaredSize(node[side]);
  if (declared !== null) {
    return declared;
  }
  if (node.type === 'text') {
    return textExtent(node, side);
  }
  const children = childrenOf(node);
  if (!children.length || depth >= MAX_DEPTH) {
    return null;
  }
  const sizes = children.map((child) => extentOf(child, side, depth + 1) ?? 0);
  const padding = paddingOf(node.padding, side === 'width' ? 0 : 1);
  if (node.layout === 'none') {
    return Math.max(...children.map((child, at) => numberOf(child[side === 'width' ? 'x' : 'y']) + sizes[at]!));
  }
  const along = (node.layout === 'vertical') === (side === 'height');

  return (along ? sizes.reduce((sum, size) => sum + size, 0) + numberOf(node.gap) * (sizes.length - 1) : Math.max(...sizes)) + padding;
}

function withinReach(file: unknown): void {
  withinLimits(file);
  const byId = new Map<string, unknown>();
  const index = (node: unknown): void => {
    const { id } = node as { id?: unknown };
    typeof id === 'string' && byId.set(id, node);
    nestedIn(node).forEach(index);
  };
  index(file);
  withinLimits(file, (node) => {
    const { type, ref } = node as { type?: unknown; ref?: unknown };
    const target = type === 'ref' && typeof ref === 'string' ? byId.get(ref) : undefined;

    return target ? [...nestedIn(node), target] : nestedIn(node);
  });
}

function itemOf(node: Json, depth = 0): DesignItem {
  return {
    id: textOf(node.id),
    name: textOf(node.name) || textOf(node.type),
    kind: textOf(node.type),
    width: extentOf(node, 'width'),
    height: extentOf(node, 'height'),
    ...(node.type === 'text' && { text: textOf(node.content) }),
    ...(node.reusable === true && { reusable: true }),
    children: depth >= MAX_DEPTH ? [] : childrenOf(node).map((child) => itemOf(child, depth + 1))
  };
}

const variableName = (name: string, kind: Kind): string => (name.startsWith('--') ? name : projectNameOf(kind, name.replaceAll('.', '/')));

function valueOf(type: string, name: string, value: unknown): { kind: Kind; value: string } | null {
  if (type === 'color') {
    const colour = colourOf(textOf(value));

    return colour ? { kind: Kind.Color, value: textOf(value) } : null;
  }
  if (type === 'number' && typeof value === 'number') {
    return { kind: kindOfName(name) ?? Kind.Spacing, value: `${value}px` };
  }

  return type === 'string' && /font|family/i.test(name) && textOf(value) ? { kind: Kind.Font, value: textOf(value) } : null;
}

function tokensOf(file: Json): ImportToken[] {
  const defaults = Object.fromEntries(Object.entries(objectOf(file.themes)).map(([axis, values]) => [axis, listOf(values)[0]]));

  return Object.entries(objectOf(file.variables)).flatMap(([name, raw]) => {
    const { type, value } = objectOf(raw);
    const entries = Array.isArray(value) ? value.map(objectOf) : [{ value }];

    return entries.flatMap((entry) => {
      const found = valueOf(textOf(type), name, entry.value);
      if (!found) {
        return [];
      }
      const other = Object.entries(objectOf(entry.theme)).find(([axis, chosen]) => defaults[axis] !== chosen);

      return [{ name: variableName(name, found.kind), kind: found.kind, value: found.value, ...(other && { mode: String(other[1]).toLowerCase() }) }];
    });
  });
}

const refOf = (url: string): string => createHash('sha256').update(url).digest('hex').slice(0, HASH_LENGTH);

function imagesIn(value: unknown, found: Map<string, string> = new Map()): Map<string, string> {
  if (Array.isArray(value)) {
    value.forEach((each) => imagesIn(each, found));
  }
  if (!isObject(value)) {
    return found;
  }
  if (value.type === 'image' && textOf(value.url)) {
    found.set(textOf(value.url), textOf(value.name) || textOf(value.url));
  }
  Object.values(value).forEach((each) => imagesIn(each, found));

  return found;
}

const within = (path: string, folder: string): boolean => path === folder || path.startsWith(`${folder}${sep}`);

function imageReader(penFile: string, root: string): Download {
  return async (url) => {
    const path = await realpath(resolve(dirname(penFile), url.slice(IMAGE_SCHEME.length))).catch(() => null);
    const allowed = path && [await realpath(dirname(penFile)), await realpath(root)].some((folder) => within(path, folder));
    const info = allowed ? await stat(path).catch(() => null) : null;
    if (!path || !info || info.size > MAX_IMAGE_BYTES) {
      return { ok: false, reason: 'the image file was not found next to the .pen or in the project' };
    }
    const bytes = await readFile(path);
    const extension = pictureExtension(bytes);

    return extension ? { ok: true, bytes, extension } : { ok: false, reason: 'not a png, jpg, gif or webp image' };
  };
}

export function parsePen(text: string): Json {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new DesignRefusal(UNREADABLE_PEN);
  }
  if (!isObject(file) || !Array.isArray(file.children)) {
    throw new DesignRefusal(UNREADABLE_PEN);
  }

  return file;
}

export async function readPen(path: string): Promise<Json> {
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) {
    throw new DesignRefusal('No .pen file at that path.');
  }
  if (info.size > MAX_PEN_BYTES) {
    throw new DesignRefusal('That .pen file is over 20 MB.');
  }

  return parsePen(await readFile(path, 'utf8'));
}

export function pencilData(file: Json, path: string, root: string): DesignData {
  withinReach(file);
  const items = childrenOf(file).map((node) => itemOf(node));
  const images = imagesIn(file);
  const urlsBy = Object.fromEntries([...images.keys()].map((url) => [refOf(url), `${IMAGE_SCHEME}${url}`]));

  const drawn = (id: string, imageUrl: ImageUrlOf): { root: BoxNode; width: number; height: number; warnings: string[] } => {
    const item = findItem(items, id);
    const scene = item && pencilScene(file, id, undefined, imageUrl);
    if (!item || !scene?.nodes.length) {
      throw new DesignRefusal(`Nothing to convert for ${id}.`);
    }
    const warnings = scene.leftOut.map(({ kind, count }) => `${item.name}: ${count} ${kind} left out`);
    const width = item.width ?? 0;
    const height = item.height ?? 0;

    return { root: boxed(item.name, scene.nodes.map((node) => nodeOf(node, warnings)), width, height), width, height, warnings };
  };

  const componentOf = (id: string, imageUrl: ImageUrlOf): DesignComponent => {
    const { root: box, warnings } = drawn(id, imageUrl);

    return { id, name: findItem(items, id)!.name, description: '', props: [], variants: [{ values: {}, root: box }], warnings };
  };

  const reusable = (list: DesignItem[]): DesignItem[] => list.flatMap((item) => [...(item.reusable ? [item] : []), ...reusable(item.children)]);

  const screenOf = ({ id, ids, name }: ScreenAsk, imageUrl: ImageUrlOf) => drawnScreen(id, name, ids.map((each) => drawn(each, imageUrl)));

  return {
    kind: DesignKind.Pencil,
    tool: DesignTool.Pencil,
    name: path.split(sep).at(-1)!,
    items,
    components: () => reusable(items).map(({ id, name }) => ({ id, name, variants: [] })),
    tokens: async () => tokensOf(file),
    picture: async () => null,
    download: imageReader(path, root),
    source: ({ screens, components }) => {
      const asked = [...screens.flatMap((screen) => screen.ids), ...components].flatMap((id) => [...imagesIn(rawNode(file, id)).entries()]);

      return {
        folder: FOLDER,
        tool: DesignTool.Pencil,
        images: urlsBy,
        imageRefs: asked.map(([url, layer]) => ({ ref: refOf(url), layer })),
        fonts: fontsIn(file),
        read: (urls) => {
          const imageUrl: ImageUrlOf = (url) => (urls[refOf(url)]?.startsWith(IMAGE_SCHEME) ? null : (urls[refOf(url)] ?? null));

          return { design: { components: components.map((id) => componentOf(id, imageUrl)), warnings: [] }, screens: screens.map((screen) => screenOf(screen, imageUrl)) };
        }
      };
    }
  };
}

function rawNode(value: unknown, id: string): Json | null {
  for (const node of listOf(objectOf(value).children).filter(isObject)) {
    const found = node.id === id ? node : rawNode(node, id);
    if (found) {
      return found;
    }
  }

  return null;
}

function fontsIn(value: unknown, found: Set<string> = new Set()): string[] {
  if (Array.isArray(value)) {
    value.forEach((each) => fontsIn(each, found));
  }
  if (isObject(value)) {
    const family = textOf(value.fontFamily);
    family && !family.startsWith('$') && found.add(family);
    Object.values(value).forEach((each) => fontsIn(each, found));
  }

  return [...found];
}
