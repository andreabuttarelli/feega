import { createHash } from 'node:crypto';
import { parse } from '@babel/parser';
import { iconImports } from '../../source-map/src/icon-imports';
import { layerName } from '../../source-map/src/layer-names.js';

export type RowSource = { file: string; line: number; col: number };

export type Row = {
  name: string;
  tag: string;
  display: string;
  direction: string;
  position: string;
  source: RowSource | null;
  component: boolean;
  count: number;
  instance: number;
  children: Row[];
};

export type Tree = { ok: true; rows: Row[] } | { ok: false; reason: string };

type Node = { type?: string; [key: string]: any };

export type Facts = { tag: string; attrs: Map<string, string>; texts: string[]; style: Map<string, string> };

type Reading = { file: string; icons: Map<string, string>; components: Map<string, Node>; open: Set<string> };

const HOST_TAG = /^[a-z][\w-]*$/;
const MOTION_OBJECTS = new Set(['motion', 'm']);
const ICON_TAG = 'svg';
const TEXT_NODE = 3;
const SKIPPED_KEYS = new Set(['loc', 'extra', 'leadingComments', 'trailingComments', 'innerComments']);
const DEFAULT_DISPLAY = 'block';
const DEFAULT_DIRECTION = 'row';
const DEFAULT_POSITION = 'static';

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null;

function literalOf(value: Node | null | undefined): string | null {
  const inner = value?.type === 'JSXExpressionContainer' ? value.expression : value;
  if (inner?.type === 'StringLiteral') {
    return inner.value;
  }
  if (inner?.type === 'TemplateLiteral' && inner.expressions.length === 0) {
    return inner.quasis[0].value.cooked ?? null;
  }

  return null;
}

function styleOf(attribute: Node): Map<string, string> {
  const object = attribute.value?.expression;
  const style = new Map<string, string>();
  if (object?.type !== 'ObjectExpression') {
    return style;
  }
  for (const property of object.properties) {
    const key = property.key?.name ?? property.key?.value;
    const value = literalOf(property.value);
    key && value !== null && style.set(key, value);
  }

  return style;
}

function attributesOf(opening: Node): { attrs: Map<string, string>; style: Map<string, string> } {
  const attrs = new Map<string, string>();
  let style = new Map<string, string>();
  for (const attribute of opening.attributes) {
    const name = attribute.name?.name;
    if (attribute.type !== 'JSXAttribute' || typeof name !== 'string') {
      continue;
    }
    if (name === 'style') {
      style = styleOf(attribute);
      continue;
    }
    const value = literalOf(attribute.value);
    value !== null && attrs.set(name, value);
  }

  return { attrs, style };
}

const textsOf = (children: Node[]): string[] =>
  children.flatMap((child) => {
    if (child.type === 'JSXText') {
      return [child.value];
    }
    const literal = child.type === 'JSXExpressionContainer' ? literalOf(child) : null;

    return literal === null ? [] : [literal];
  });

const elementOf = ({ tag, attrs, texts, style }: Facts) => ({
  tagName: tag.toUpperCase(),
  id: attrs.get('id') ?? '',
  classList: (attrs.get('className') ?? '').split(/\s+/).filter(Boolean),
  childNodes: texts.map((textContent) => ({ nodeType: TEXT_NODE, textContent })),
  getAttribute: (name: string) => attrs.get(name) ?? null,
  ownerDocument: { defaultView: { getComputedStyle: () => ({ display: style.get('display') ?? DEFAULT_DISPLAY, flexDirection: style.get('flexDirection') ?? '' }) } }
});

export function rowAt(facts: Facts, at: { line: number; col: number }, children: Row[], file: string): Row {
  return {
    name: layerName(elementOf(facts)),
    tag: facts.tag,
    display: facts.style.get('display') ?? DEFAULT_DISPLAY,
    direction: facts.style.get('flexDirection') ?? DEFAULT_DIRECTION,
    position: facts.style.get('position') ?? DEFAULT_POSITION,
    source: { file, ...at },
    component: false,
    count: 1,
    instance: 0,
    children
  };
}

const rowOf = (facts: Facts, opening: Node, children: Row[], file: string): Row => rowAt(facts, { line: opening.loc.start.line, col: opening.loc.start.column + 1 }, children, file);

const hostTagOf = (name: Node): string | null => {
  if (name.type === 'JSXIdentifier' && HOST_TAG.test(name.name)) {
    return name.name;
  }
  const member = name.type === 'JSXMemberExpression' && name.object.type === 'JSXIdentifier' && MOTION_OBJECTS.has(name.object.name) && HOST_TAG.test(name.property.name);

  return member ? name.property.name : null;
};

function collect(value: unknown, reading: Reading): Row[] {
  if (Array.isArray(value)) {
    return value.flatMap((one) => collect(one, reading));
  }
  if (!isNode(value)) {
    return [];
  }
  if (value.type === 'JSXElement') {
    return elementRows(value, reading);
  }
  if (value.type === 'JSXFragment') {
    return collect(value.children, reading);
  }

  return Object.entries(value).flatMap(([key, one]) => (SKIPPED_KEYS.has(key) ? [] : collect(one, reading)));
}

function componentRows(name: string, children: Row[], reading: Reading): Row[] {
  const body = reading.components.get(name);
  if (!body || reading.open.has(name)) {
    return children;
  }
  reading.open.add(name);
  const rows = collect(body, reading);
  reading.open.delete(name);

  return rows;
}

function elementRows(element: Node, reading: Reading): Row[] {
  const opening = element.openingElement;
  const name = opening.name;
  const host = hostTagOf(name);
  const inner = collect(element.children, reading);
  if (host) {
    const { attrs, style } = attributesOf(opening);

    return [rowOf({ tag: host, attrs, texts: textsOf(element.children), style }, opening, inner, reading.file)];
  }
  if (name.type === 'JSXIdentifier' && reading.icons.has(name.name)) {
    const { attrs, style } = attributesOf(opening);

    return [rowOf({ tag: ICON_TAG, attrs, texts: [], style }, opening, [], reading.file)];
  }

  return name.type === 'JSXIdentifier' ? componentRows(name.name, inner, reading) : inner;
}

const isComponentFunction = (node: Node | null | undefined): node is Node => node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression' || node?.type === 'FunctionDeclaration';

function componentsOf(program: Node): Map<string, Node> {
  const found = new Map<string, Node>();
  for (const statement of program.body) {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type === 'FunctionDeclaration' && declaration.id) {
      found.set(declaration.id.name, declaration.body);
    }
    for (const one of declaration?.type === 'VariableDeclaration' ? declaration.declarations : []) {
      isComponentFunction(one.init) && one.id.type === 'Identifier' && found.set(one.id.name, one.init.body);
    }
  }

  return found;
}

function rootOf(program: Node, components: Map<string, Node>, name: string): unknown {
  const named = name ? components.get(name) : undefined;
  if (named) {
    return named;
  }
  const exported = program.body.find((statement: Node) => statement.type === 'ExportDefaultDeclaration')?.declaration;
  if (!exported) {
    return program.body;
  }
  if (exported.type === 'Identifier') {
    return components.get(exported.name) ?? exported;
  }

  return isComponentFunction(exported) ? exported.body : exported;
}

const pluginsOf = (file: string): ('jsx' | 'typescript')[] => (file.endsWith('.tsx') || file.endsWith('.ts') ? ['jsx', 'typescript'] : ['jsx']);

export function readTree(code: string, file: string, exportName = ''): Tree {
  try {
    const ast = parse(code, { sourceType: 'module', plugins: pluginsOf(file), errorRecovery: true });
    const [first] = ast.errors ?? [];
    if (first) {
      return { ok: false, reason: first.message };
    }
    const program = ast.program as unknown as Node;
    const components = componentsOf(program);
    const reading: Reading = { file, icons: iconImports(code), components, open: new Set() };

    return { ok: true, rows: collect(rootOf(program, components, exportName), reading) };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

export type Stamped = Tree & { stamp: string };

const cache = new Map<string, { code: string; read: Stamped }>();

export type Reader = (code: string, file: string, exportName: string) => Tree;

export function stampedTree(code: string, file: string, exportName = '', reader: Reader = readTree): Stamped {
  const hit = cache.get(`${file}#${exportName}`);
  if (hit?.code === code) {
    return hit.read;
  }
  const read = { ...reader(code, file, exportName), stamp: createHash('sha1').update(code).digest('hex') };
  cache.set(`${file}#${exportName}`, { code, read });

  return read;
}
