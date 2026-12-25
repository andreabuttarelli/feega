import { parse as parseJs } from '@babel/parser';
import { parse as parseSvelte } from 'svelte/compiler';
import type { ProjectFiles } from './files';
import { ancestors, dirOf } from './framework';

export enum Column {
  Loading = 'loading',
  Empty = 'empty',
  Error = 'error',
  SignedOut = 'signed-out'
}

export enum Verdict {
  Present = 'present',
  Missing = 'missing',
  NotNeeded = 'not-needed',
  Unknown = 'unknown'
}

export enum Drawn {
  Force = 'force',
  Data = 'data',
  SignedOut = 'signed-out'
}

export enum Why {
  ServerOnly = 'server-only',
  OwnFlag = 'own-flag',
  OwnCheck = 'own-check',
  NotFollowed = 'not-followed',
  HandledElsewhere = 'handled-elsewhere',
  MayWait = 'may-wait'
}

export type Check = { verdict: Verdict; way: Drawn | null; why: Why | null; file: string | null; line: number | null };

export type Checks = Record<Column, Check>;

export type Spot = { file: string; line: number };

export type PageAsk = { file: string; server: string[]; next: boolean; guard: Spot | null };

type Node = { type: string; start?: number; [key: string]: unknown };

type Hit = Spot & { column: Column; prop: string | null };

type Facts = {
  hits: Hit[];
  weak: Set<Column>;
  passed: Set<string>;
  reads: boolean;
  sends: boolean;
  awaits: boolean;
  streams: boolean;
  list: boolean;
  auth: boolean;
  gatedLib: boolean;
  server: boolean;
};

type Named = { column: Column; name: RegExp; shows: boolean };

const NAMES: Named[] = [
  { column: Column.Loading, name: /^([Ii]s|[Hh]as)?_?([Ll]oading|[Pp]ending|[Ff]etching|[Ss]ubmitting|[Ss]aving)$|[a-z](Loading|Pending|Fetching|Submitting|Saving)$|^loading[A-Z]/, shows: true },
  { column: Column.Error, name: /^([Ii]s|[Hh]as)?_?([Ee]rrors?|err|[Ff]ailed|[Ff]ailure)$|[a-z](Error|Failed|Failure)$|^error[A-Z]|^form\.(message|error)$/, shows: true },
  { column: Column.Empty, name: /^([Ii]s)?_?[Ee]mpty$|[a-z]Empty$/, shows: true },
  { column: Column.SignedOut, name: /^(user|currentUser|session|userId|account|isSignedIn|isAuthenticated|isLoggedIn|loggedIn|authed)$/, shows: false },
  { column: Column.SignedOut, name: /^(isSignedOut|signedOut|isGuest)$/, shows: true }
];

const LITERALS: Record<string, Column> = { loading: Column.Loading, pending: Column.Loading, error: Column.Error, empty: Column.Empty, unauthenticated: Column.SignedOut };

const FLAGGED = new Set([Column.Loading, Column.Error]);

const ELEMENTS: Record<string, Column> = { Suspense: Column.Loading, SignedOut: Column.SignedOut, Unauthenticated: Column.SignedOut };

const CONVENTIONS: { column: Column; name: RegExp }[] = [
  { column: Column.Loading, name: /(^|\/)loading\.[jt]sx?$/ },
  { column: Column.Error, name: /(^|\/)(\+error\.svelte|error\.[jt]sx?)$/ }
];

const GATED_LIB = /^(@clerk\/|convex\/react$|next-auth\/react$|@supabase\/auth-helpers-react$|@tanstack\/react-query$|swr$)/;
const READ_CALL = /^(fetch|axios|axios\.get|ky|ky\.get|useQuery|useSuspenseQuery|useInfiniteQuery|useSWR|useSWRInfinite|createQuery)$|\.(useQuery|useInfiniteQuery|useSuspenseQuery)$|\.from$/;
const SEND_CALL = /^(useMutation|axios\.(post|put|patch|delete))$|\.useMutation$/;
const AUTH_CALL = /^(useUser|useAuth|useSession|getServerSession|currentUser|auth)$/;
const WRITE_METHOD = /^(post|put|patch|delete)$/i;
const NOT_A_SOURCE = /^(Array|Object|Buffer)\.from$/;

const SERVER_FILE = /(^|\/)\+(page|layout)(\.server)?\.[jt]s$|(^|\/)\+server\.[jt]s$|\.server\.[jt]sx?$|(^|\/)lib\/server\//;
const UI_FILE = /\.(svelte|[jt]sx)$/;
const USE_CLIENT = /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*['"]use client['"]/;
const CLIENT_HOOK = /\b(useState|useEffect|useReducer|useSWR|useQuery)\b/;

const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]|\bimport\s+['"]([^'"]+)['"]/g;
const LOCAL = /^(\.|\$lib(\/|$)|@\/|~\/|#)/;
const NOT_CODE = /\.(css|scss|sass|less|json|svg|png|jpe?g|gif|webp|avif|woff2?|mp4|md)(\?.*)?$|\/\$types(\.js)?$|\.generated|\/generated\//;
const EXTENSIONS = ['', '.svelte', '.svelte.ts', '.ts', '.tsx', '.js', '.jsx', '/index.svelte', '/index.ts', '/index.tsx', '/index.js', '/index.jsx'];
const ALIASES: [string, string][] = [['$lib', 'src/lib'], ['@/', 'src/'], ['@/', ''], ['~/', 'src/'], ['~/', '']];
const DEPTH = 3;

function joined(dir: string, spec: string): string {
  const out = dir === '.' ? [] : dir.split('/');
  for (const part of spec.split('/')) {
    if (part === '..') {
      out.pop();
    } else if (part !== '.') {
      out.push(part);
    }
  }

  return out.join('/');
}

function resolved(known: Set<string>, from: string, spec: string): string | null {
  const aliased = ALIASES.filter(([prefix]) => spec.startsWith(prefix)).map(([prefix, target]) => target + spec.slice(prefix.length));
  const bases = aliased.length > 0 ? aliased : spec.startsWith('.') ? [joined(dirOf(from), spec)] : [];
  const tries = bases.flatMap((base) => [base, base.replace(/\.js$/, '')]).flatMap((base) => EXTENSIONS.map((extension) => base + extension));

  return tries.find((one) => known.has(one) && /\.(svelte|[jt]sx?)$/.test(one)) ?? null;
}

export function followed(files: ProjectFiles, roots: string[]): { list: string[]; lost: boolean } {
  const known = new Set(files.list);
  const found = new Set(roots);
  let layer = roots;
  let lost = false;

  for (let depth = 0; depth < DEPTH; depth++) {
    const next: string[] = [];
    for (const file of layer) {
      for (const match of files.read(file).matchAll(IMPORT)) {
        const spec = match[1] ?? match[2];
        if (!LOCAL.test(spec) || NOT_CODE.test(spec)) {
          continue;
        }
        const hit = resolved(known, file, spec);
        lost ||= hit === null;
        if (hit && !found.has(hit)) {
          found.add(hit);
          next.push(hit);
        }
      }
    }
    layer = next;
  }

  return { list: [...found], lost };
}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

const childrenOf = (node: Node): Node[] => Object.entries(node).flatMap(([key, value]) => (key === 'loc' || key === 'comments' || key === 'leadingComments' || key === 'trailingComments' ? [] : Array.isArray(value) ? value.filter(isNode) : isNode(value) ? [value] : []));

const some = (node: Node, test: (one: Node) => boolean): boolean => test(node) || childrenOf(node).some((child) => some(child, test));

const isJsx = (node: Node) => node.type === 'JSXElement' || node.type === 'JSXFragment';

const rendersOut = (node: Node): boolean => some(node, (one) => isJsx(one) || (one.type === 'ReturnStatement' && one.argument !== null && one.argument !== undefined));

function nameOf(node: Node | null | undefined): string {
  if (!node) {
    return '';
  }
  if (node.type === 'Identifier' || node.type === 'JSXIdentifier') {
    return node.name as string;
  }
  if (node.type === 'ChainExpression' || node.type === 'TSNonNullExpression') {
    return nameOf(node.expression as Node);
  }
  if (node.type !== 'MemberExpression' && node.type !== 'OptionalMemberExpression') {
    return '';
  }
  const object = nameOf(node.object as Node);
  const property = nameOf(node.property as Node);

  return object === '' ? property : `${object}.${property}`;
}

const lastOf = (name: string) => name.slice(name.lastIndexOf('.') + 1);

type Seen = { column: Column; shows: boolean; name: string };

function named(path: string): Seen[] {
  if (path === '') {
    return [];
  }
  if (lastOf(path) === 'length') {
    return [{ column: Column.Empty, shows: false, name: path }];
  }
  const rule = NAMES.find((one) => one.name.test(lastOf(path)) || one.name.test(path));

  return rule ? [{ column: rule.column, shows: rule.shows, name: path.split('.')[0] }] : [];
}

const flipped = (seen: Seen[]) => seen.map((one) => ({ ...one, shows: !one.shows }));

const EQUALS = new Set(['===', '==']);

function compared(node: Node): Seen[] {
  const left = node.left as Node;
  const right = node.right as Node;
  const operator = node.operator as string;
  const path = nameOf(left);
  const value = right.type === 'Literal' || right.type === 'StringLiteral' || right.type === 'NumericLiteral' ? right.value : right.type === 'NullLiteral' ? null : nameOf(right) === 'undefined' ? null : undefined;

  if (lastOf(path) === 'length' && typeof value === 'number') {
    const whenNone = (EQUALS.has(operator) && value === 0) || (operator === '<' && value === 1) || (operator === '<=' && value === 0);

    return [{ column: Column.Empty, shows: whenNone, name: path.split('.')[0] }];
  }
  if (typeof value === 'string' && LITERALS[value]) {
    return [{ column: LITERALS[value], shows: !operator.startsWith('!'), name: path.split('.')[0] }];
  }
  if (value === null) {
    return operator.startsWith('!') ? named(path) : flipped(named(path));
  }

  return [...conditions(left), ...conditions(right)];
}

function conditions(node: Node): Seen[] {
  if (node.type === 'UnaryExpression' && node.operator === '!') {
    return flipped(conditions(node.argument as Node));
  }
  if (node.type === 'LogicalExpression') {
    return [...conditions(node.left as Node), ...conditions(node.right as Node)];
  }
  if (node.type === 'BinaryExpression') {
    return compared(node);
  }

  return named(nameOf(node));
}

const emptyFacts = (server: boolean): Facts => ({ hits: [], weak: new Set(), passed: new Set(), reads: false, sends: false, awaits: false, streams: false, list: false, auth: false, gatedLib: false, server });

function propsOf(node: Node): string[] {
  const pattern = node.type === 'VariableDeclarator' && nameOf((node.init as Node | null)?.callee as Node) === '$props' ? (node.id as Node) : null;
  const component = node.type === 'FunctionDeclaration' && /^[A-Z]/.test(nameOf(node.id as Node)) ? (node.params as Node[])[0] : null;
  const exported = node.type === 'ExportNamedDeclaration' && (node.declaration as Node | null)?.type === 'VariableDeclaration' && (node.declaration as Node).kind === 'let';
  const lets = exported ? ((node.declaration as Node).declarations as Node[]).map((one) => nameOf(one.id as Node)) : [];
  const shape = pattern ?? component;

  return shape?.type === 'ObjectPattern' ? (shape.properties as Node[]).map((one) => nameOf((one.key ?? one.argument) as Node)) : lets;
}

function isArrayLiteral(node: Node | undefined, constants: Set<string>): boolean {
  if (!node) {
    return false;
  }
  if (node.type === 'ArrayExpression' || constants.has(nameOf(node))) {
    return true;
  }
  if (node.type === 'TSAsExpression') {
    return isArrayLiteral(node.expression as Node, constants);
  }

  return false;
}

const isFixedList = (node: Node) => node.type === 'VariableDeclarator' && ((node.init as Node | null)?.type === 'ArrayExpression' ? ((node.init as Node).elements as unknown[]).length > 0 : (node.init as Node | null)?.type === 'TSAsExpression');

const isWrite = (call: Node) => (call.arguments as Node[]).some((arg) => arg.type === 'ObjectExpression' && (arg.properties as Node[]).some((one) => nameOf(one.key as Node) === 'method' && WRITE_METHOD.test(String((one.value as Node).value))));

const streamsSomething = (node: Node) => some(node, (one) => one.type === 'ObjectProperty' && (one.value as Node).type === 'CallExpression');

const loadsSomething = (node: Node) => some(node, (one) => one.type === 'AwaitExpression' || (one.type === 'ObjectProperty' && (one.value as Node).type === 'CallExpression'));

function treeOf(file: string, text: string): Node[] {
  if (file.endsWith('.svelte')) {
    const root = parseSvelte(text, { modern: true }) as unknown as Record<string, Node | null>;

    return [root.module, root.instance, root.fragment].filter(isNode);
  }
  const plugins: ('jsx' | 'typescript')[] = file.endsWith('.ts') ? ['typescript'] : file.endsWith('.tsx') ? ['jsx', 'typescript'] : ['jsx'];

  return [parseJs(text, { sourceType: 'module', plugins, errorRecovery: true }).program as unknown as Node];
}

function scan(file: string, text: string, next: boolean): Facts {
  const server = SERVER_FILE.test(file) || (next && !USE_CLIENT.test(text) && !CLIENT_HOOK.test(text));
  const facts = emptyFacts(server);
  const roots = treeOf(file, text);
  const ui = !SERVER_FILE.test(file) && (UI_FILE.test(file) || roots.some((root) => some(root, isJsx)));
  const lineAt = (index: number) => text.slice(0, index).split('\n').length;
  const props = new Set<string>();
  const constants = new Set<string>();
  const hit = (column: Column, node: Node, name = '') => facts.hits.push({ column, file, line: lineAt(node.start ?? 0), prop: props.has(name) ? name : null });
  const tested = (test: Node, node: Node, hasElse: boolean) => {
    for (const one of conditions(test)) {
      if (one.shows || hasElse) {
        hit(one.column, node, one.name);
      } else {
        facts.weak.add(one.column);
      }
    }
  };

  const visit: Record<string, (node: Node, inJsx: boolean) => void> = {
    IfStatement: (node) => ui && rendersOut(node.consequent as Node) && tested(node.test as Node, node, Boolean(node.alternate)),
    ConditionalExpression: (node, inJsx) => ui && (inJsx || some(node, isJsx)) && tested(node.test as Node, node, true),
    LogicalExpression: (node, inJsx) => ui && node.operator !== '??' && (inJsx || some(node.right as Node, isJsx)) && tested(node.left as Node, node, false),
    IfBlock: (node) => tested(node.test as Node, node, Boolean(node.alternate)),
    EachBlock: (node) => {
      facts.list ||= !isArrayLiteral(node.expression as Node, constants);
      node.fallback && hit(Column.Empty, node);
    },
    AwaitBlock: (node) => {
      facts.awaits = true;
      node.pending && hit(Column.Loading, node);
      node.catch && hit(Column.Error, node);
    },
    JSXOpeningElement: (node) => {
      const column = ELEMENTS[nameOf(node.name as Node)];
      column && hit(column, node);
    },
    JSXAttribute: (node) => facts.passed.add(nameOf(node.name as Node)),
    Attribute: (node) => {
      facts.passed.add(node.name as string);
      facts.sends ||= node.name === 'method' && Array.isArray(node.value) && WRITE_METHOD.test(String((node.value as Node[])[0]?.data));
    },
    CallExpression: (node) => {
      const callee = node.callee as Node;
      const name = nameOf(callee);
      const writes = SEND_CALL.test(name) || (READ_CALL.test(name) && isWrite(node));
      facts.sends ||= writes;
      facts.reads ||= !writes && READ_CALL.test(name) && !NOT_A_SOURCE.test(name);
      facts.auth ||= AUTH_CALL.test(name);
      lastOf(name) === 'catch' && facts.weak.add(Column.Error);
      facts.awaits ||= !server && name.startsWith('data.') && lastOf(name) === 'then';
      facts.list ||= lastOf(name) === 'map' && !isArrayLiteral(callee.object as Node, constants) && (node.arguments as Node[]).some((arg) => some(arg, isJsx));
    },
    CatchClause: () => facts.weak.add(Column.Error),
    ImportDeclaration: (node) => (facts.gatedLib ||= !server && GATED_LIB.test(String((node.source as Node).value))),
    AwaitExpression: (node) => {
      facts.reads ||= next && server && ui;
      facts.awaits ||= !server && nameOf(node.argument as Node).startsWith('data.');
    },
    VariableDeclarator: (node) => {
      const id = node.id as Node;
      const init = node.init as Node | null;
      const state = id.type === 'ArrayPattern' && nameOf(init?.callee as Node) === 'useState' ? nameOf((id.elements as Node[])[0]) : nameOf(init?.callee as Node) === '$state' ? nameOf(id) : '';
      named(state).filter((one) => FLAGGED.has(one.column)).forEach((one) => hit(one.column, node));
      if (nameOf(id) === 'load' && server && init) {
        facts.reads ||= loadsSomething(init);
        facts.streams ||= streamsSomething(init);
      }
      if (nameOf(id) === 'actions' && server) {
        facts.sends = true;
      }
    },
    FunctionDeclaration: (node) => (facts.reads ||= server && /^(load|getServerSideProps|getStaticProps)$/.test(nameOf(node.id as Node)) && loadsSomething(node)),
    Identifier: (node) => named(node.name as string).filter((one) => FLAGGED.has(one.column)).forEach((one) => facts.weak.add(one.column))
  };

  const walk = (node: Node, inJsx: boolean) => {
    propsOf(node).forEach((name) => props.add(name));
    isFixedList(node) && constants.add(nameOf(node.id as Node));
    visit[node.type]?.(node, inJsx);
    const inside = inJsx || node.type === 'JSXExpressionContainer';
    childrenOf(node).forEach((child) => walk(child, inside));
  };

  roots.forEach((root) => walk(root, false));

  return facts;
}

const MEMO_LIMIT = 4000;
const memo = new Map<string, Facts | null>();

function factsOf(file: string, text: string, next: boolean): Facts | null {
  const key = `${next}\0${file}\0${text}`;
  const known = memo.get(key);
  if (known !== undefined) {
    return known;
  }
  memo.size >= MEMO_LIMIT && memo.clear();
  let facts: Facts | null = null;
  try {
    facts = scan(file, text, next);
  } catch {
    facts = null;
  }
  memo.set(key, facts);

  return facts;
}

type Page = { own: Set<string>; next: boolean; loadingFiles: boolean; facts: Facts[]; lost: boolean; conventions: { column: Column; file: string }[]; guard: Spot | null; guarded: boolean };

const present = (at: Spot, way: Drawn | null, why: Why | null = null): Check => ({ verdict: Verdict.Present, way, why, file: at.file, line: at.line });

const plain = (verdict: Verdict, why: Why | null = null): Check => ({ verdict, way: null, why, file: null, line: null });

function drawing(page: Page, column: Column): { way: Drawn | null; why: Why | null } {
  const client = page.facts.filter((one) => !one.server);
  if (page.facts.some((one) => one.gatedLib)) {
    return { way: Drawn.Force, why: null };
  }
  if (column === Column.SignedOut) {
    return { way: null, why: Why.OwnCheck };
  }
  if (client.some((one) => one.reads)) {
    return { way: Drawn.Data, why: null };
  }

  return { way: null, why: page.facts.some((one) => one.server && (one.reads || one.sends || one.streams)) ? Why.ServerOnly : Why.OwnFlag };
}

enum Need {
  Yes = 'yes',
  No = 'no',
  Unsure = 'unsure'
}

const needed = (yes: boolean): Need => (yes ? Need.Yes : Need.No);

function loadingNeed(page: Page): Need {
  if (page.facts.some((one) => one.awaits || (!one.server && one.reads))) {
    return Need.Yes;
  }
  if (!page.facts.some((one) => one.reads)) {
    return Need.No;
  }
  const hasClient = page.facts.some((one) => !one.server);
  const doubt = page.facts.some((one) => one.streams) || (page.next && (page.loadingFiles || hasClient));

  return doubt ? Need.Unsure : Need.No;
}

const NEEDS: Record<Column, (page: Page) => Need> = {
  [Column.Loading]: loadingNeed,
  [Column.Empty]: (page) => needed(page.facts.some((one) => one.reads) && page.facts.some((one) => one.list)),
  [Column.Error]: (page) => needed(page.facts.some((one) => one.reads || one.sends)),
  [Column.SignedOut]: (page) => needed(page.facts.some((one) => one.auth))
};

const serverOnly = (page: Page) => page.facts.some((one) => one.server && one.reads);

function codeHit(page: Page, column: Column): Spot | null {
  const passed = new Set(page.facts.flatMap((one) => [...one.passed]));

  return page.facts.flatMap((one) => one.hits).find((one) => one.column === column && (one.prop === null || page.own.has(one.file) || passed.has(one.prop))) ?? null;
}

function checkOf(page: Page, column: Column): Check {
  if (column === Column.SignedOut && page.guard) {
    return present(page.guard, Drawn.SignedOut);
  }
  const found = codeHit(page, column);
  if (found) {
    const { way, why } = drawing(page, column);

    return present(found, way, why);
  }
  const boundary = serverOnly(page) ? page.conventions.find((one) => one.column === column) : undefined;
  if (boundary) {
    return present({ file: boundary.file, line: 1 }, null, Why.ServerOnly);
  }
  const need = NEEDS[column](page);
  if (page.lost) {
    return plain(Verdict.Unknown, Why.NotFollowed);
  }
  if (need !== Need.Yes) {
    return need === Need.No ? plain(Verdict.NotNeeded) : plain(Verdict.Unknown, Why.MayWait);
  }
  const elsewhere = page.facts.some((one) => one.weak.has(column)) || (column === Column.SignedOut && page.guarded);

  return elsewhere ? plain(Verdict.Unknown, Why.HandledElsewhere) : plain(Verdict.Missing);
}

const GUARD_FILE = /(^|\/)(middleware|proxy|hooks\.server)\.[jt]s$/;

export function checksOf(files: ProjectFiles, ask: PageAsk): Checks {
  const { list, lost } = followed(files, [ask.file, ...ask.server]);
  const client = new Set(followed(files, [ask.file]).list);
  const scanned = list.map((file) => {
    const facts = factsOf(file, files.read(file), ask.next);

    return facts && { ...facts, server: facts.server || !client.has(file) };
  });
  const folders = new Set(ancestors(dirOf(ask.file)));
  const page: Page = {
    own: new Set([ask.file, ...ask.server]),
    next: ask.next,
    loadingFiles: files.list.some((file) => CONVENTIONS.some((one) => one.column === Column.Loading && one.name.test(file))),
    facts: scanned.filter((one): one is Facts => one !== null),
    lost: lost || scanned.includes(null),
    conventions: files.list.flatMap((file) => CONVENTIONS.filter((one) => folders.has(dirOf(file)) && one.name.test(file)).map((one) => ({ column: one.column, file }))),
    guard: ask.guard,
    guarded: files.list.some((file) => GUARD_FILE.test(file))
  };

  return Object.fromEntries(Object.values(Column).map((column) => [column, checkOf(page, column)])) as Checks;
}
