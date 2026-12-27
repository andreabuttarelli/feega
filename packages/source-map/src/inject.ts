import { createRequire } from 'node:module';
import { parse as parseJs } from '@babel/parser';
import MagicString from 'magic-string';
import { parse as parseHtml } from 'parse5';
import { iconImports, pascalOf } from './icon-imports.ts';

export const SOURCE_ATTR = 'data-feega-src';
export const ICON_ATTR = 'data-feega-icon';

type Tag = { nameEnd: number; line: number; col: number; icon?: string };

type NativeTag = { offset: number; line: number; col: number; name: string };

type NativeParser = { jsxTags: (source: string, filename: string) => NativeTag[] };

type Finder = (code: string, file: string) => Tag[];

type AstNode = { type?: string; [key: string]: unknown };

const require = createRequire(import.meta.url);

const NATIVE_ADDON = '../../native/feega-native.darwin-arm64.node';

let cachedNative: NativeParser | null | undefined;

function loadNative(): NativeParser | null {
  if (cachedNative !== undefined) {
    return cachedNative;
  }
  try {
    cachedNative = require(NATIVE_ADDON) as NativeParser;
  } catch {
    cachedNative = null;
  }
  return cachedNative;
}

const HOST_TAG = /^[a-z][\w-]*$/;

const MOTION_IMPORT = /import\s+([^;'"]+?)\s+from\s*['"](?:motion(?:\/[\w-]+)?|framer-motion(?:\/[\w-]+)?)['"]/g;
const MOTION_EXPORTS = new Set(['motion', 'm']);
const NAMESPACE_IMPORT = /\*\s+as\s+([\w$]+)/;
const NAMED_IMPORTS = /\{([^}]*)\}/;

function motionNames(code: string): Set<string> {
  const names = new Set<string>();
  for (const [, clause] of code.matchAll(MOTION_IMPORT)) {
    const namespace = NAMESPACE_IMPORT.exec(clause)?.[1];
    namespace && names.add(namespace);
    for (const entry of NAMED_IMPORTS.exec(clause)?.[1].split(',') ?? []) {
      const [imported, local] = entry.trim().split(/\s+as\s+/);
      MOTION_EXPORTS.has(imported) && names.add(local ?? imported);
    }
  }
  return names;
}

type Named = AstNode & { name?: string; end: number };

const isMotionTag = (name: AstNode, motion: Set<string>): boolean => {
  const member = name as AstNode & { object: Named; property: Named };
  return name.type === 'JSXMemberExpression' && member.object.type === 'JSXIdentifier' && motion.has(member.object.name ?? '') && HOST_TAG.test(member.property.name ?? '');
};

const NOT_STAMPED = new Set(['html', 'head', 'meta', 'link', 'title', 'base', 'script', 'style']);

const FINDERS: Record<string, Finder> = {
  '.jsx': (code, file) => jsxTags(code, ['jsx'], file),
  '.js': (code, file) => jsxTags(code, ['jsx'], file),
  '.mjs': (code, file) => jsxTags(code, ['jsx'], file),
  '.tsx': (code, file) => jsxTags(code, ['jsx', 'typescript'], file),
  '.svelte': svelteTags,
  '.vue': vueTags,
  '.html': htmlTags,
  '.astro': astroTags
};

const SCRIPT_EXTENSIONS = new Set(['.js', '.mjs']);

export const MAPPED_EXTENSIONS = Object.keys(FINDERS).filter((ext) => !SCRIPT_EXTENSIONS.has(ext));

export function injectSource(code: string, file: string): string | null {
  const finder = FINDERS[extensionOf(file)];
  if (!finder || code.includes(SOURCE_ATTR)) {
    return null;
  }

  const tags = finder(code, file);
  if (tags.length === 0) {
    return null;
  }

  const out = new MagicString(code);
  for (const tag of tags) {
    const icon = tag.icon ? ` ${ICON_ATTR}="${tag.icon}"` : '';
    out.appendLeft(tag.nameEnd, ` ${SOURCE_ATTR}="${file}:${tag.line}:${tag.col}"${icon}`);
  }
  return out.toString();
}

function extensionOf(file: string): string {
  const clean = file.split('?')[0];
  return clean.slice(clean.lastIndexOf('.'));
}

function jsxTags(code: string, plugins: ('jsx' | 'typescript')[], file: string): Tag[] {
  const icons = iconImports(code);
  const motion = motionNames(code);
  const native = loadNative();
  if (native) {
    const tags: Tag[] = [];
    for (const tag of native.jsxTags(code, file)) {
      const dot = tag.name.indexOf('.');
      if (dot > 0) {
        if (motion.has(tag.name.slice(0, dot)) && HOST_TAG.test(tag.name.slice(dot + 1))) {
          tags.push({ nameEnd: tag.offset, line: tag.line, col: tag.col });
        }
        continue;
      }
      const icon = icons.get(tag.name);
      if (HOST_TAG.test(tag.name) || icon) {
        tags.push({ nameEnd: tag.offset, line: tag.line, col: tag.col, icon });
      }
    }
    return tags;
  }

  const ast = parseJs(code, { sourceType: 'module', plugins, errorRecovery: true });
  const tags: Tag[] = [];

  walk(ast.program as unknown as AstNode, (node) => {
    if (node.type !== 'JSXOpeningElement') {
      return;
    }

    const name = node.name as Named;
    const icon = icons.get(name.name ?? '');
    if (isMotionTag(name, motion)) {
      const at = (node.loc as { start: { line: number; column: number } }).start;
      tags.push({ nameEnd: name.end, line: at.line, col: at.column + 1 });
      return;
    }
    if (name.type !== 'JSXIdentifier' || !(HOST_TAG.test(name.name ?? '') || icon)) {
      return;
    }

    const start = (node.loc as { start: { line: number; column: number } }).start;
    tags.push({ nameEnd: name.end, line: start.line, col: start.column + 1, icon });
  });

  return tags;
}

function svelteTags(code: string): Tag[] {
  const { parse } = require('svelte/compiler') as { parse: (src: string, opts: { modern: true }) => AstNode };
  const ast = parse(code, { modern: true });
  const lineStarts = lineStartsOf(code);
  const icons = iconImports(code);
  const tags: Tag[] = [];

  walk(ast.fragment as AstNode, (node) => {
    const icon = node.type === 'Component' ? icons.get(node.name as string) : undefined;
    if (node.type !== 'RegularElement' && !icon) {
      return;
    }

    const start = node.start as number;
    const nameEnd = start + 1 + (node.name as string).length;
    tags.push({ nameEnd, ...position(lineStarts, start), icon });
  });

  return tags;
}

type HtmlNode = { nodeName: string; childNodes?: HtmlNode[]; content?: HtmlNode; sourceCodeLocation?: { startTag?: { startOffset: number; startLine: number; startCol: number } } };

function htmlTags(code: string): Tag[] {
  const tags: Tag[] = [];
  const visit = (node: HtmlNode) => {
    const start = node.sourceCodeLocation?.startTag;
    if (start && !NOT_STAMPED.has(node.nodeName)) {
      tags.push({ nameEnd: start.startOffset + 1 + node.nodeName.length, line: start.startLine, col: start.startCol });
    }
    node.childNodes?.forEach(visit);
    if (node.content) {
      visit(node.content);
    }
  };
  visit(parseHtml(code, { sourceCodeLocationInfo: true }) as unknown as HtmlNode);
  return tags;
}

type AstroElement = { name: string; start: number };

type AstroNode = { type: string; name?: string; position?: { start: { offset: number } }; children?: AstroNode[] };

type AstroParser = { module: string; elementsOf: (parsed: unknown, code: string) => AstroElement[] };

const MODULE_NOT_FOUND = 'MODULE_NOT_FOUND';

const ASTRO_PARSERS: AstroParser[] = [
  { module: '@astrojs/compiler/sync', elementsOf: legacyElements },
  { module: '@astrojs/compiler-rs', elementsOf: rustElements }
];

function legacyElements(parsed: unknown, code: string): AstroElement[] {
  const charOffsetOf = charOffsets(code);
  const elements: AstroElement[] = [];
  const visit = (node: AstroNode) => {
    const byteStart = node.position?.start.offset;
    if (node.type === 'element' && node.name && byteStart !== undefined) {
      elements.push({ name: node.name, start: charOffsetOf(byteStart) });
    }
    node.children?.forEach(visit);
  };
  visit((parsed as { ast: AstroNode }).ast);
  return elements;
}

type JsxElement = { type: 'JSXElement'; openingElement: { start: number; name: { type: string; name: string } } };

function rustElements(parsed: unknown): AstroElement[] {
  const elements: AstroElement[] = [];
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') {
      return;
    }
    const { type, openingElement } = value as Partial<JsxElement>;
    if (type === 'JSXElement' && openingElement?.name.type === 'JSXIdentifier') {
      elements.push({ name: openingElement.name.name, start: openingElement.start });
    }
    Object.values(value).forEach(visit);
  };
  visit((parsed as { ast: unknown }).ast);
  return elements;
}

type AstroElementFinder = (code: string) => AstroElement[];

let cachedAstroParser: AstroElementFinder | null | undefined;

function loadAstroParser(): AstroElementFinder | null {
  if (cachedAstroParser !== undefined) {
    return cachedAstroParser;
  }
  for (const { module, elementsOf } of ASTRO_PARSERS) {
    try {
      const { parse } = require(module) as { parse: (src: string) => unknown };
      cachedAstroParser = (code) => elementsOf(parse(code), code);
      return cachedAstroParser;
    } catch (error) {
      if ((error as { code?: string }).code !== MODULE_NOT_FOUND) {
        throw error;
      }
    }
  }

  cachedAstroParser = null;
  return null;
}

function astroTags(code: string): Tag[] {
  const elementsOf = loadAstroParser();
  if (!elementsOf) {
    return [];
  }

  const lineStarts = lineStartsOf(code);

  return elementsOf(code)
    .filter(({ name }) => HOST_TAG.test(name) && !NOT_STAMPED.has(name))
    .map(({ name, start }) => ({ nameEnd: start + 1 + name.length, ...position(lineStarts, start) }));
}

function charOffsets(code: string): (byteOffset: number) => number {
  const byteToChar: number[] = [];
  let char = 0;
  for (const point of code) {
    const bytes = Buffer.byteLength(point);
    for (let i = 0; i < bytes; i++) {
      byteToChar.push(char);
    }
    char += point.length;
  }
  byteToChar.push(char);
  return (byteOffset) => byteToChar[byteOffset];
}

const VUE_ELEMENT = 1;
const VUE_PLAIN_TAG = 0;
const VUE_COMPONENT_TAG = 1;

type VueNode = { type: number; tag?: string; tagType?: number; loc: { start: { offset: number } }; children?: VueNode[] };

function vueTags(code: string): Tag[] {
  const { parse } = require('@vue/compiler-sfc') as { parse: (src: string) => { descriptor: { template: { ast: VueNode } | null } } };
  const template = parse(code).descriptor.template;
  if (!template) {
    return [];
  }
  const lineStarts = lineStartsOf(code);
  const icons = iconImports(code);
  const tags: Tag[] = [];
  const visit = (node: VueNode) => {
    const icon = node.tagType === VUE_COMPONENT_TAG && node.tag ? icons.get(pascalOf(node.tag)) : undefined;
    if (node.type === VUE_ELEMENT && node.tag && (node.tagType === VUE_PLAIN_TAG || icon)) {
      const start = node.loc.start.offset;
      tags.push({ nameEnd: start + 1 + node.tag.length, ...position(lineStarts, start), icon });
    }
    node.children?.forEach(visit);
  };
  template.ast.children?.forEach(visit);
  return tags;
}

function lineStartsOf(code: string): number[] {
  const starts = [0];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '\n') {
      starts.push(i + 1);
    }
  }
  return starts;
}

function position(lineStarts: number[], offset: number): { line: number; col: number } {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (lineStarts[mid] <= offset) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return { line: low + 1, col: offset - lineStarts[low] + 1 };
}

function walk(node: unknown, visit: (node: AstNode) => void): void {
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, visit));
    return;
  }
  if (!node || typeof node !== 'object') {
    return;
  }

  const record = node as AstNode;
  if (typeof record.type === 'string') {
    visit(record);
  }
  for (const key in record) {
    if (key === 'loc' || key === 'parent') {
      continue;
    }
    walk(record[key], visit);
  }
}
