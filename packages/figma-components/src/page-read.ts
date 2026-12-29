import type { FigmaFile, VariableNames } from './figma-file';
import type { ImageUrls } from './images';
import { mergeFrames } from './page-merge';
import { PageKind, literalOf, type PageDoc, type PageNode } from './page-tree';
import { readFrame } from './read';
import { GENERIC_NAME, ITEM_TAG, LIST_TAG, PAGE_LANDMARKS, boxTagOf, levelsOf, looksLikeHeading, textTagOf } from './semantics';
import { slug } from './safe';
import type { Screen, WidthClass } from './screens';
import { NodeKind, type BoxNode, type Decl, type DesignNode, type TextNode } from './tree';

enum Flow {
  Row = 'row',
  Column = 'column',
  Grid = 'grid',
  Block = 'block'
}

type Parent = { tag: string; flow: Flow };

type Heading = { node: PageNode; size: number };

type Context = { headings: Heading[]; generic: string[] };

const px = (value: string | undefined) => (value && /^[\d.]+px$/.test(value) ? value : null);

const MAIN_TAG = 'main';

const RESETS: Record<string, Decl[]> = {
  p: [['margin', { literal: '0' }]],
  h1: [['margin', { literal: '0' }]],
  h2: [['margin', { literal: '0' }]],
  h3: [['margin', { literal: '0' }]],
  h4: [['margin', { literal: '0' }]],
  ul: [['margin', { literal: '0' }], ['padding', { literal: '0' }], ['list-style', { literal: 'none' }]],
  a: [['text-decoration', { literal: 'none' }]],
  button: [['border', { literal: 'none' }], ['cursor', { literal: 'pointer' }], ['padding', { literal: '0' }], ['background-color', { literal: 'transparent' }]]
};

const BACKGROUND = new Set(['background-image', 'background-size', 'background-position']);

const IMAGE_URL = /^url\("([^"]+)"\)$/;

const without = (decls: Decl[], names: Set<string>) => decls.filter(([property]) => !names.has(property));

function flowOf(decls: Decl[]): Flow {
  const display = literalOf(decls, 'display');
  if (display === 'grid') {
    return Flow.Grid;
  }

  return display === 'flex' ? (literalOf(decls, 'flex-direction')?.startsWith('column') ? Flow.Column : Flow.Row) : Flow.Block;
}

const CAPPED: Decl = ['max-width', { literal: '100%' }];

const WRAPPING_TEXT: Record<string, string> = { pre: 'pre-wrap' };

const has = (decls: Decl[], property: string) => decls.some(([name]) => name === property);

function fitted(decls: Decl[], hasChildren: boolean): Decl[] {
  const fixed = literalOf(decls, 'position') !== 'absolute' && px(literalOf(decls, 'width'));
  const row = hasChildren && flowOf(decls) === Flow.Row;
  const wraps = row && !has(decls, 'flex-wrap') && !has(decls, 'overflow');
  const capped = (fixed || wraps) && !has(decls, 'max-width');
  const wrapping = decls.map(([property, value]): Decl => (property === 'white-space' && value.literal && WRAPPING_TEXT[value.literal] ? [property, { literal: WRAPPING_TEXT[value.literal]! }] : [property, value]));

  return [...wrapping, ...(wraps ? [['flex-wrap', { literal: 'wrap' }] as Decl] : []), ...(capped ? [CAPPED] : [])];
}

function sized(decls: Decl[], hasChildren: boolean, parent: Parent | null): Decl[] {
  const yielding = hasChildren && literalOf(decls, 'position') !== 'absolute' && (!parent || parent.flow === Flow.Column || parent.flow === Flow.Block);

  return decls.flatMap(([property, value]): Decl[] => {
    if (property === 'width' && yielding && px(value.literal)) {
      return parent ? [['width', { literal: '100%' }], ['max-width', value]] : [['width', { literal: '100%' }]];
    }

    return property === 'height' && hasChildren ? [['min-height', value]] : [[property, value]];
  });
}

function wrapped(decls: Decl[]): Decl[] {
  return decls.length > 0 ? [...decls, ['display', { literal: 'flex' }], ['flex-direction', { literal: 'column' }]] : decls;
}

function defaulted(decls: Decl[], tag: string): Decl[] {
  const present = new Set(decls.map(([property]) => property));

  return [...(RESETS[tag] ?? []).filter(([property]) => !present.has(property)), ...decls];
}

const freeKey = (base: string, taken: Set<string>): string => {
  let key = base;
  for (let n = 2; taken.has(key); n++) {
    key = `${base}-${n}`;
  }
  taken.add(key);

  return key;
};

function keyed(node: DesignNode, tag: string, taken: Set<string>, context: Context): string {
  if (GENERIC_NAME.test(node.name.trim())) {
    context.generic.push(node.name.trim());

    return freeKey(tag === 'div' ? 'block' : tag, taken);
  }

  return freeKey(slug(node.name, 'part'), taken);
}

function textOf(node: TextNode, parent: Parent, taken: Set<string>, context: Context): PageNode {
  const tag = parent.tag === LIST_TAG ? ITEM_TAG : textTagOf(parent.tag);
  const page: PageNode = { kind: PageKind.Text, tag, name: node.name, key: keyed(node, tag, taken, context), decls: fitted(sized(node.decls, true, parent), false), media: {}, children: [], text: node.text };
  const size = Number.parseFloat(literalOf(node.decls, 'font-size') ?? '0');
  if (tag === 'p' && looksLikeHeading(node.name, node.text, size)) {
    context.headings.push({ node: page, size });
  }

  return page;
}

function imageOf(box: BoxNode, taken: Set<string>, context: Context): PageNode | null {
  const url = IMAGE_URL.exec(literalOf(box.decls, 'background-image') ?? '')?.[1];
  if (!url || box.children.length > 0) {
    return null;
  }

  return { kind: PageKind.Image, tag: 'img', name: box.name, key: keyed(box, 'img', taken, context), decls: [...without(box.decls, BACKGROUND), ['object-fit', { literal: 'cover' }]], media: {}, children: [], src: url };
}

function elementOf(box: BoxNode, parent: Parent | null, taken: Set<string>, context: Context): PageNode {
  const tag = parent?.tag === LIST_TAG ? ITEM_TAG : parent ? boxTagOf(box.name) : 'div';
  const own = new Set<string>();
  const here: Parent = { tag, flow: flowOf(box.decls) };
  const children = box.children.flatMap((child) => pageOf(child, here, own, context) ?? []);

  return { kind: PageKind.Element, tag, name: box.name, key: parent ? keyed(box, tag, taken, context) : 'page', decls: fitted(sized(box.decls, children.length > 0, parent), children.length > 0), media: {}, children };
}

function pageOf(node: DesignNode, parent: Parent, taken: Set<string>, context: Context): PageNode | null {
  if (node.kind === NodeKind.Text) {
    return textOf(node, parent, taken, context);
  }
  if (node.kind === NodeKind.Box) {
    return imageOf(node, taken, context) ?? elementOf(node, parent, taken, context);
  }
  if (node.kind === NodeKind.Vector) {
    return { kind: PageKind.Vector, tag: 'svg', name: node.name, key: keyed(node, 'svg', taken, context), decls: node.decls, media: {}, children: [], vector: node };
  }
  if (node.kind === NodeKind.Instance) {
    return { kind: PageKind.Instance, tag: 'div', name: node.name, key: keyed(node, 'div', taken, context), decls: wrapped(node.decls), media: {}, children: [], instance: node };
  }

  return null;
}

function mainOf(root: PageNode): PageNode {
  const middle = root.children.filter((child) => !PAGE_LANDMARKS.has(child.tag));
  const first = root.children.indexOf(middle[0]!);
  const contiguous = middle.length > 0 && middle.every((child, at) => root.children[first + at] === child);
  if (!contiguous || flowOf(root.decls) !== Flow.Column) {
    return root;
  }
  const inherited = ['gap', 'align-items'].flatMap((property): Decl[] => root.decls.filter(([name]) => name === property));
  const main: PageNode = { kind: PageKind.Element, tag: MAIN_TAG, name: 'Main', key: 'main', media: {}, children: middle, decls: [['display', { literal: 'flex' }], ['flex-direction', { literal: 'column' }], ['align-self', { literal: 'stretch' }], ...inherited] };

  return { ...root, children: [...root.children.slice(0, first), main, ...root.children.slice(first + middle.length)] };
}

function finished(node: PageNode): PageNode {
  return { ...node, decls: defaulted(node.decls, node.tag), children: node.children.map(finished) };
}

function pageRoot(root: BoxNode, context: Context): PageNode {
  const page = mainOf(elementOf(root, null, new Set(), context));
  const levels = levelsOf(context.headings.map(({ size }) => size));
  context.headings.forEach(({ node }, at) => {
    node.tag = `h${levels[at]}`;
  });

  return finished(page);
}

function defaultNames(screen: string, names: string[]): string[] {
  const unique = [...new Set(names)];
  if (unique.length === 0) {
    return [];
  }
  const [subject, verb, pronoun] = unique.length === 1 ? ['layer', 'kept its', 'it'] : ['layers', 'kept their', 'them'];

  return [`${screen}: ${unique.length} ${subject} ${verb} default name (${unique.join(', ')}), rename ${pronoun} in Figma`];
}

export function readScreen(file: FigmaFile, screen: Screen, variables: VariableNames, images: ImageUrls): PageDoc {
  const warnings = [...screen.warnings];
  const trees = screen.frames.map((frame) => {
    const read = readFrame(file, frame.node, variables, images);
    const context: Context = { headings: [], generic: [] };
    const root = pageRoot(read.root, context);
    warnings.push(...read.warnings.map((warning) => `${screen.name}: ${warning}`));

    return { widthClass: frame.widthClass, root, generic: context.generic };
  });
  warnings.push(...defaultNames(screen.name, trees[0]?.generic ?? []));
  const merged = mergeFrames(screen.name, trees);

  return { name: screen.name, slug: screen.slug, root: merged.root, classes: merged.classes, warnings: [...warnings, ...merged.warnings] };
}

export type DrawnFrame = { widthClass: WidthClass; root: BoxNode };

export function docOfBoxes(name: string, slug: string, frames: DrawnFrame[], warnings: string[]): PageDoc {
  const trees = frames.map(({ widthClass, root }) => ({ widthClass, root: pageRoot(root, { headings: [], generic: [] }) }));
  const merged = mergeFrames(name, trees);

  return { name, slug, root: merged.root, classes: merged.classes, warnings: [...warnings, ...merged.warnings] };
}
