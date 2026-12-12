import { posix } from 'node:path';
import { parse } from '@babel/parser';

export type RouteRef = { spec: string; local: string | null; imported: string | null; fromDir: boolean };

export type ConfigEntry = { abs: string; own: string | null; parent: string; ref: RouteRef | null; at: number };

export type AddAsk = { own: string; spec: string };

export type RouterConfig = { entries: ConfigEntry[]; add: (entry: ConfigEntry, ask: AddAsk) => string | null };

type Node = { type: string; start: number; end: number; [key: string]: any };

enum Shape {
  Object = 'object',
  Jsx = 'jsx',
  Call = 'call'
}

type Found = { shape: Shape; node: Node; own: string | null; ref: RouteRef | null; hasPath: boolean };

type Edit = { start: number; end: number; text: string };

const COMPONENT_KEYS = new Set(['component', 'Component', 'element', 'lazy']);
const COPY_SKIPPED = new Set(['path', 'index', 'id', 'children', 'name', 'redirect', 'alias']);
const SKIPPED_NODE_KEYS = new Set(['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra']);
const ROUTE_CALLS = new Set(['route', 'index', 'layout', 'prefix']);
const ROUTE_TAG = 'Route';
const INDENT_STEP = '  ';
const SPEC_EXTENSION = /\.(tsx?|jsx?|vue|svelte|mjs|cjs)$/;
const LEADING_SPACE = /^[ \t]*/;

const nodeIs = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

function childrenOf(node: Node): Node[] {
  return Object.entries(node)
    .filter(([key]) => !SKIPPED_NODE_KEYS.has(key))
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .filter(nodeIs);
}

const parsed = (text: string): Node | null => {
  try {
    return parse(text, { sourceType: 'module', plugins: ['jsx', 'typescript'] }).program as unknown as Node;
  } catch {
    return null;
  }
};

const keyName = (property: Node): string | null => {
  if (property.type !== 'ObjectProperty' || property.computed) {
    return null;
  }

  return property.key.type === 'Identifier' ? property.key.name : property.key.type === 'StringLiteral' ? property.key.value : null;
};

const literalOf = (node: Node | null | undefined): string | null => (node?.type === 'StringLiteral' ? node.value : null);

type Imports = Map<string, { spec: string; imported: string }>;

function importsOf(program: Node): Imports {
  const found: Imports = new Map();
  for (const statement of program.body as Node[]) {
    if (statement.type !== 'ImportDeclaration') {
      continue;
    }
    for (const specifier of statement.specifiers as Node[]) {
      const imported = specifier.type === 'ImportDefaultSpecifier' ? 'default' : specifier.type === 'ImportSpecifier' ? (specifier.imported.name ?? specifier.imported.value) : null;
      if (imported) {
        found.set(specifier.local.name, { spec: statement.source.value, imported });
      }
    }
  }

  return found;
}

function dynamicSpec(node: Node): string | null {
  if (node.type === 'CallExpression' && node.callee.type === 'Import') {
    return literalOf(node.arguments[0]);
  }
  if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
    return node.body.type === 'BlockStatement' ? null : dynamicSpec(node.body);
  }
  if (node.type === 'AwaitExpression') {
    return dynamicSpec(node.argument);
  }

  return null;
}

const identifierRef = (name: string, imports: Imports): RouteRef | null => {
  const imported = imports.get(name);

  return imported ? { spec: imported.spec, local: name, imported: imported.imported, fromDir: false } : null;
};

function refOfValue(value: Node, imports: Imports): RouteRef | null {
  if (value.type === 'Identifier') {
    return identifierRef(value.name, imports);
  }
  if (value.type === 'JSXElement' && value.openingElement.name.type === 'JSXIdentifier') {
    return identifierRef(value.openingElement.name.name, imports);
  }
  const spec = dynamicSpec(value);

  return spec ? { spec, local: null, imported: null, fromDir: false } : null;
}

function objectEntry(node: Node, imports: Imports): Found | null {
  const props = (node.properties as Node[]).map((property) => [keyName(property), property] as const);
  const valueOf = (name: string) => props.find(([key]) => key === name)?.[1].value as Node | undefined;
  const own = literalOf(valueOf('path'));
  const hasPath = own !== null || valueOf('index')?.value === true;
  const component = props.find(([key]) => key !== null && COMPONENT_KEYS.has(key))?.[1];
  const hasChildren = valueOf('children') !== undefined;
  if (!hasPath || (!component && !hasChildren)) {
    return null;
  }

  return { shape: Shape.Object, node, own, hasPath, ref: component ? refOfValue(component.value, imports) : null };
}

function jsxEntry(node: Node, imports: Imports): Found | null {
  const name = node.openingElement.name;
  if (name.type !== 'JSXIdentifier' || name.name !== ROUTE_TAG) {
    return null;
  }
  const attributes = (node.openingElement.attributes as Node[]).filter((attribute) => attribute.type === 'JSXAttribute');
  const attribute = (key: string) => attributes.find((candidate) => candidate.name.name === key);
  const path = attribute('path')?.value;
  const own = path?.type === 'StringLiteral' ? path.value : path?.type === 'JSXExpressionContainer' ? literalOf(path.expression) : null;
  const component = attributes.find((candidate) => COMPONENT_KEYS.has(candidate.name.name));
  const value = component?.value?.type === 'JSXExpressionContainer' ? (component.value.expression as Node) : null;

  return { shape: Shape.Jsx, node, own, hasPath: own !== null || attribute('index') !== undefined, ref: value ? refOfValue(value, imports) : null };
}

function callEntry(node: Node): Found | null {
  const callee = node.callee;
  if (callee.type !== 'Identifier' || !ROUTE_CALLS.has(callee.name)) {
    return null;
  }
  const [first, second] = node.arguments as Node[];
  const own = callee.name === 'route' || callee.name === 'prefix' ? literalOf(first) : null;
  const file = callee.name === 'route' ? literalOf(second) : callee.name === 'index' || callee.name === 'layout' ? literalOf(first) : null;
  if ((callee.name === 'route' || callee.name === 'prefix') && own === null) {
    return null;
  }
  if (callee.name !== 'prefix' && file === null) {
    return null;
  }

  return { shape: Shape.Call, node, own, hasPath: callee.name !== 'layout', ref: file ? { spec: file, local: null, imported: null, fromDir: true } : null };
}

function foundAt(node: Node, imports: Imports): Found | null {
  if (node.type === 'ObjectExpression') {
    return objectEntry(node, imports);
  }
  if (node.type === 'JSXElement') {
    return jsxEntry(node, imports);
  }

  return node.type === 'CallExpression' ? callEntry(node) : null;
}

const joined = (parent: string, own: string | null): string => {
  if (own === null || own === '') {
    return parent;
  }

  return own.startsWith('/') ? own.replace(/\/$/, '') || '/' : `${parent.replace(/\/$/, '')}/${own}`;
};

function collect(node: Node, parent: string, imports: Imports, out: { found: Found; abs: string; parent: string }[]): void {
  const found = foundAt(node, imports);
  const abs = found ? joined(parent, found.own) : parent;
  if (found) {
    out.push({ found, abs, parent });
  }
  for (const child of childrenOf(node)) {
    collect(child, abs, imports, out);
  }
}

const lineIndent = (text: string, at: number): string => LEADING_SPACE.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))![0];

const startsLine = (text: string, at: number): boolean => text.slice(text.lastIndexOf('\n', at - 1) + 1, at).trim() === '';

function isReference(parent: Node, key: string): boolean {
  if ((parent.type === 'MemberExpression' || parent.type === 'OptionalMemberExpression') && key === 'property') {
    return Boolean(parent.computed);
  }
  if (parent.type === 'ObjectProperty' && key === 'key') {
    return Boolean(parent.computed) || Boolean(parent.shorthand);
  }

  return true;
}

function renames(node: Node, from: string, to: string, out: Edit[], parent: Node | null = null, key = ''): void {
  const named = node.type === 'Identifier' || node.type === 'JSXIdentifier';
  if (named && node.name === from && (!parent || isReference(parent, key))) {
    out.push({ start: node.start, end: node.end, text: parent?.type === 'ObjectProperty' && parent.shorthand ? `${from}: ${to}` : to });
    return;
  }
  for (const [name, value] of Object.entries(node)) {
    if (SKIPPED_NODE_KEYS.has(name)) {
      continue;
    }
    for (const child of (Array.isArray(value) ? value : [value]).filter(nodeIs)) {
      if (parent?.type === 'ObjectProperty' && parent.shorthand && key === 'value') {
        continue;
      }
      renames(child, from, to, out, node, name);
    }
  }
}

function applied(text: string, base: number, edits: Edit[]): string {
  return edits
    .toSorted((a, b) => b.start - a.start)
    .reduce((out, edit) => `${out.slice(0, edit.start - base)}${edit.text}${out.slice(edit.end - base)}`, text);
}

type Source = { text: string; spec: (node: Node) => Edit[]; local: string | null; fresh: string };

function sliceOf(text: string, node: Node, source: Source): string {
  const edits: Edit[] = [];
  if (source.local) {
    renames(node, source.local, source.fresh, edits);
  } else {
    edits.push(...source.spec(node));
  }

  return applied(text.slice(node.start, node.end), node.start, edits);
}

function specEdits(text: string, entry: Found, ask: AddAsk): (node: Node) => Edit[] {
  return (scope) => {
    const out: Edit[] = [];
    const walk = (node: Node) => {
      if (node.type === 'StringLiteral' && node.value === entry.ref?.spec) {
        out.push({ start: node.start, end: node.end, text: `${text[node.start]}${ask.spec}${text[node.start]}` });
      }
      childrenOf(node).forEach(walk);
    };
    walk(scope);

    return out;
  };
}

const quoteOf = (text: string, node: Node | undefined): string => (node?.type === 'StringLiteral' ? text[node.start] : "'");

function objectCopy(text: string, entry: Found, ask: AddAsk, source: Source): string {
  const node = entry.node;
  const props = node.properties as Node[];
  const pathProperty = props.find((property) => keyName(property) === 'path');
  const kept = props.filter((property) => !COPY_SKIPPED.has(keyName(property) ?? ''));
  const quote = quoteOf(text, pathProperty?.value);
  const lines = [`path: ${quote}${ask.own}${quote}`, ...kept.map((property) => sliceOf(text, property, source))];
  const multiline = text.slice(node.start, node.end).includes('\n');
  if (!multiline) {
    return `{ ${lines.join(', ')} }`;
  }
  const indent = lineIndent(text, node.start);
  const inner = props[0] && startsLine(text, props[0].start) ? lineIndent(text, props[0].start) : `${indent}${INDENT_STEP}`;

  return `{\n${lines.map((line) => `${inner}${line}`).join(',\n')}\n${indent}}`;
}

function jsxCopy(text: string, entry: Found, ask: AddAsk, source: Source): string {
  const attributes = (entry.node.openingElement.attributes as Node[]).filter((attribute) => attribute.type !== 'JSXAttribute' || !COPY_SKIPPED.has(attribute.name.name));
  const parts = [`path="${ask.own}"`, ...attributes.map((attribute) => sliceOf(text, attribute, source))];

  return `<${ROUTE_TAG} ${parts.join(' ')} />`;
}

function callCopy(text: string, entry: Found, ask: AddAsk): string {
  const name = entry.node.callee.name;
  const file = (entry.node.arguments as Node[]).find((argument) => argument.type === 'StringLiteral' && argument.value === entry.ref?.spec);
  const quote = quoteOf(text, file);
  const path = `${quote}${ask.own}${quote}`;

  return `route(${path}, ${quote}${ask.spec}${quote})`;
}

function copyOf(text: string, entry: Found, ask: AddAsk, source: Source): string {
  if (entry.shape === Shape.Object) {
    return objectCopy(text, entry, ask, source);
  }

  return entry.shape === Shape.Jsx ? jsxCopy(text, entry, ask, source) : callCopy(text, entry, ask);
}

function inserted(text: string, node: Node, copy: string): string {
  const after = /^\s*,/.exec(text.slice(node.end));
  const own = startsLine(text, node.start);
  const indent = lineIndent(text, node.start);
  const jsxSibling = node.type === 'JSXElement';
  const separator = own ? `\n${indent}` : ' ';
  if (jsxSibling) {
    return `${text.slice(0, node.end)}${own ? `\n${indent}` : ''}${copy}${text.slice(node.end)}`;
  }
  if (after) {
    const at = node.end + after[0].length;

    return `${text.slice(0, at)}${separator}${copy},${text.slice(at)}`;
  }

  return `${text.slice(0, node.end)},${separator}${copy}${text.slice(node.end)}`;
}

const takenNames = (node: Node, found = new Set<string>()): Set<string> => {
  if (node.type === 'Identifier') {
    found.add(node.name);
  }
  childrenOf(node).forEach((child) => takenNames(child, found));

  return found;
};

const WORDS = /[^A-Za-z0-9]+/;

export const identifierFor = (spec: string, taken: Set<string>): string => {
  const base = posix.basename(spec).replace(SPEC_EXTENSION, '');
  const words = base.split(WORDS).filter(Boolean);
  const name = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('') || 'Page';
  const safe = /^\d/.test(name) ? `Page${name}` : name;
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? safe : `${safe}${n}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
};

function importLine(entry: Found, program: Node, ask: AddAsk, fresh: string, text: string): string {
  const imported = entry.ref!.imported;
  const quote = quoteOf(text, (program.body as Node[]).find((s) => s.type === 'ImportDeclaration')?.source);

  return imported === 'default' ? `import ${fresh} from ${quote}${ask.spec}${quote};` : `import { ${imported} as ${fresh} } from ${quote}${ask.spec}${quote};`;
}

function withImport(text: string, program: Node, line: string): string {
  const last = [...(program.body as Node[])].reverse().find((statement) => statement.type === 'ImportDeclaration');
  if (!last) {
    return `${line}\n${text}`;
  }

  return `${text.slice(0, last.end)}\n${line}${text.slice(last.end)}`;
}

const ROUTES_MODULE = '@react-router/dev/routes';

function withRouteCall(text: string): string {
  const program = parsed(text);
  const declaration = (program?.body as Node[] | undefined)?.find((statement) => statement.type === 'ImportDeclaration' && statement.source.value === ROUTES_MODULE);
  const specifiers = (declaration?.specifiers ?? []) as Node[];
  if (!declaration || specifiers.some((specifier) => specifier.local.name === 'route')) {
    return text;
  }

  return `${text.slice(0, specifiers[0].end)}, route${text.slice(specifiers[0].end)}`;
}

export function readRouterConfig(text: string): RouterConfig | null {
  const parsedProgram = parsed(text);
  if (!parsedProgram) {
    return null;
  }
  const program: Node = parsedProgram;

  const imports = importsOf(program);
  const gathered: { found: Found; abs: string; parent: string }[] = [];
  collect(program, '', imports, gathered);

  const entries: ConfigEntry[] = gathered.map(({ found, abs, parent }) => ({ abs: abs || '/', own: found.own, parent, ref: found.ref, at: found.node.start }));

  function add(entry: ConfigEntry, ask: AddAsk): string | null {
    const index = entries.indexOf(entry);
    const found = gathered[index]?.found;
    if (!found || !found.ref) {
      return null;
    }
    const namesInUse = takenNames(program);
    const local = found.ref.local;
    const fresh = local ? identifierFor(ask.spec, namesInUse) : '';
    const source: Source = { text, local, fresh, spec: specEdits(text, found, ask) };
    const copy = copyOf(text, found, ask, source);
    const edited = inserted(text, found.node, copy);
    const imported = local ? withImport(edited, parsed(edited) ?? program, importLine(found, program, ask, fresh, text)) : edited;
    const out = found.shape === Shape.Call ? withRouteCall(imported) : imported;

    return parsed(out) ? out : null;
  }

  return { entries, add };
}
