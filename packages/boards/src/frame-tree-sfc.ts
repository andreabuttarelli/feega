import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseFragment } from 'parse5';
import { rowAt, type Facts, type Row, type Tree } from './frame-tree';

type Node = { type?: string | number; [key: string]: any };

export type SvelteCompiler = { parse: (code: string, options: { modern: true }) => { fragment: Node } };

export type VueCompiler = { parse: (code: string) => { descriptor: { template: { ast: Node } | null } } };

const VUE_ELEMENT = 1;
const VUE_TEXT = 2;
const VUE_PLAIN_TAG = 0;
const VUE_ATTRIBUTE = 6;
const SKIPPED_KEYS = new Set(['parent', 'metadata', 'loc']);
const MISSING_SVELTE = 'The project has no Svelte compiler to read this frame with';
const MISSING_VUE = 'The project has no Vue compiler to read this frame with';

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null;

const camel = (name: string): string => name.replace(/-([a-z])/g, (_all, letter: string) => letter.toUpperCase());

function styleOf(text: string): Map<string, string> {
  const style = new Map<string, string>();
  for (const declaration of text.split(';')) {
    const at = declaration.indexOf(':');
    at > 0 && style.set(camel(declaration.slice(0, at).trim()), declaration.slice(at + 1).trim());
  }

  return style;
}

const factsOf = (tag: string, attributes: [string, string][], texts: string[]): Facts => {
  const attrs = new Map(attributes.map(([name, value]) => [name === 'class' ? 'className' : name, value]));

  return { tag, attrs, texts, style: styleOf(attrs.get('style') ?? '') };
};

function lineStartsOf(code: string): number[] {
  const starts = [0];
  for (let i = 0; i < code.length; i++) {
    code[i] === '\n' && starts.push(i + 1);
  }

  return starts;
}

function positionOf(starts: number[], offset: number): { line: number; col: number } {
  let line = 0;
  while (line + 1 < starts.length && starts[line + 1] <= offset) {
    line++;
  }

  return { line: line + 1, col: offset - starts[line] + 1 };
}

const failure = (error: unknown): Tree => ({ ok: false, reason: error instanceof Error ? error.message : String(error) });

function svelteAttributeOf(attribute: Node): [string, string][] {
  if (attribute.type !== 'Attribute') {
    return [];
  }
  const value = attribute.value;
  const text = value === true ? '' : (Array.isArray(value) ? value : [value]).map((part: Node) => (part.type === 'Text' ? part.data : '')).join('');

  return [[attribute.name, text]];
}

function svelteRows(value: unknown, code: string, starts: number[], file: string): Row[] {
  if (Array.isArray(value)) {
    return value.flatMap((one) => svelteRows(one, code, starts, file));
  }
  if (!isNode(value)) {
    return [];
  }
  const inner = Object.entries(value).flatMap(([key, one]) => (SKIPPED_KEYS.has(key) || key === 'attributes' ? [] : svelteRows(one, code, starts, file)));
  if (value.type !== 'RegularElement') {
    return inner;
  }
  const texts = (value.fragment?.nodes ?? []).flatMap((child: Node) => (child.type === 'Text' ? [child.data as string] : []));
  const facts = factsOf(value.name, (value.attributes ?? []).flatMap(svelteAttributeOf), texts);

  return [rowAt(facts, positionOf(starts, value.start), inner, file)];
}

export function readSvelteTree(code: string, file: string, compiler: SvelteCompiler | null): Tree {
  if (!compiler) {
    return { ok: false, reason: MISSING_SVELTE };
  }
  try {
    return { ok: true, rows: svelteRows(compiler.parse(code, { modern: true }).fragment, code, lineStartsOf(code), file) };
  } catch (error) {
    return failure(error);
  }
}

const vueAttributesOf = (node: Node): [string, string][] => (node.props ?? []).flatMap((prop: Node) => (prop.type === VUE_ATTRIBUTE ? [[prop.name as string, (prop.value?.content ?? '') as string] as [string, string]] : []));

function vueRows(children: Node[], starts: number[], file: string): Row[] {
  return children.flatMap((node) => {
    if (node.type !== VUE_ELEMENT) {
      return [];
    }
    const inner = vueRows(node.children ?? [], starts, file);
    if (node.tagType !== VUE_PLAIN_TAG) {
      return inner;
    }
    const texts = (node.children ?? []).flatMap((child: Node) => (child.type === VUE_TEXT ? [child.content as string] : []));

    return [rowAt(factsOf(node.tag, vueAttributesOf(node), texts), positionOf(starts, node.loc.start.offset), inner, file)];
  });
}

export function readVueTree(code: string, file: string, compiler: VueCompiler | null): Tree {
  if (!compiler) {
    return { ok: false, reason: MISSING_VUE };
  }
  try {
    const parsed = compiler.parse(code);
    const template = parsed.descriptor.template;

    return { ok: true, rows: template ? vueRows(template.ast.children ?? [], lineStartsOf(code), file) : [] };
  } catch (error) {
    return failure(error);
  }
}

const HTML_TEXT = '#text';
const HTML_SILENT = new Set(['style', 'script']);

function htmlRows(children: Node[], file: string): Row[] {
  return children.flatMap((node) => {
    const at = node.sourceCodeLocation;
    if (!node.tagName || HTML_SILENT.has(node.tagName) || !at) {
      return [];
    }
    const nested: Node[] = node.childNodes ?? [];
    const texts = nested.flatMap((child) => (child.nodeName === HTML_TEXT ? [child.value as string] : []));
    const attributes = (node.attrs as { name: string; value: string }[]).map(({ name, value }): [string, string] => [name, value]);

    return [rowAt(factsOf(node.tagName, attributes, texts), { line: at.startLine, col: at.startCol }, htmlRows(nested, file), file)];
  });
}

export const readHtmlTree = (code: string, file: string): Tree => ({ ok: true, rows: htmlRows(parseFragment(code, { sourceCodeLocationInfo: true }).childNodes, file) });

export function compilerOf<T>(root: string, id: string): T | null {
  try {
    return createRequire(join(root, 'package.json'))(id) as T;
  } catch {
    return null;
  }
}
