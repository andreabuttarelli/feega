import { offsetOf, openTagEnd, type LiveAt } from './class-patch';
import type { FileChange, ReadFile } from './files';
import { GLOBAL_SHEETS, entrySheets } from './font-wiring';
import { hasRule, ruleInBody, ruleSelector, Scope, usesOf } from './scoped-rule';
import type { Css } from './style-attr';
import { ElementState, pseudoOf } from './element-state';
import { UNTRACKED_ELEMENT } from './refusal';

export type ClassUses = (name: string) => Promise<number | null>;

export type ModuleWritten = { ok: true; changes: FileChange[] } | { ok: false; reason: string; at?: LiveAt };

const MODULE_IMPORT = /import\s+(\w+)\s+from\s+['"](\.{1,2}\/[^'"]+\.module\.css)['"];?/;
const MODULE_CLASS = /\sclassName=\{(\w+)\.([A-Za-z_]\w*)\}/;
const MODULE_CLASSES = /\sclassName=\{`((?:\$\{\w+\.[A-Za-z_]\w*\}\s*)+)`\}/;
const CLASS_REF = /\$\{\w+\.([A-Za-z_]\w*)\}/g;
const CLASS_ANY = /\sclassName=/;
const PLAIN_CLASS = /\sclassName="([^"{}]*)"/;
const PLAIN_IMPORT = /import\s+['"](\.{1,2}\/[^'"]+(?<!\.module)\.css)['"]/g;
const TAG_NAME = /^<([a-zA-Z][\w-]*)/;
const MODULE_NAME = 'styles';
const NO_INDENT = '';
const IMPORT_END = /(?:\bfrom\s+|^import\s+)['"][^'"\n]+['"](;?)[ \t]*$/gm;

const dirOf = (file: string) => file.slice(0, file.lastIndexOf('/') + 1);
const baseOf = (file: string) => file.slice(file.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
const camelBase = (file: string) => baseOf(file).charAt(0).toLowerCase() + baseOf(file).slice(1);

export const freshClassBase = (file: string, tag: string) => `${camelBase(file)}${tag.charAt(0).toUpperCase()}${tag.slice(1)}`;

function joinPath(dir: string, relative: string): string {
  const parts = dir.split('/').filter(Boolean);
  for (const piece of relative.split('/')) {
    if (piece === '..') {
      parts.pop();
    } else if (piece !== '.') {
      parts.push(piece);
    }
  }
  return parts.join('/');
}

function freeName(css: string, base: string): string {
  let name = base;
  for (let n = 2; new RegExp(`\\.${name}\\b`).test(css); n++) {
    name = `${base}${n}`;
  }
  return name;
}

function usedClasses(open: string): { names: string[]; attr: string } | null {
  const single = open.match(MODULE_CLASS);
  if (single) {
    return { names: [single[2]], attr: single[0] };
  }
  const many = open.match(MODULE_CLASSES);
  return many ? { names: [...many[1].matchAll(CLASS_REF)].map((m) => m[1]), attr: many[0] } : null;
}

const usesOfModule = (text: string, binding: string, name: string) => text.split(new RegExp(`\\b${binding}\\.${name}\\b`)).length - 1;

const usesOfPlain = (text: string, name: string) => usesOf(text.replace(/className=/g, 'class='), name);

type Ask = {
  read: ReadFile;
  at: LiveAt;
  text: string;
  open: string;
  start: number;
  end: number;
  css: Css;
  viewport: number | undefined;
  scope: Scope;
  ruleName: (name: string) => string;
  media?: string | null;
  within?: string | null;
  uses?: ClassUses;
};

async function sheetsOf(ask: Ask): Promise<{ path: string; before: string }[]> {
  const imported = [...ask.text.matchAll(PLAIN_IMPORT)].map((m) => joinPath(dirOf(ask.at.file), m[1]));
  const sheets: { path: string; before: string }[] = [];
  for (const path of new Set([...imported, ...(await entrySheets(ask.read)), ...GLOBAL_SHEETS])) {
    const before = await ask.read(path);
    if (before !== null) {
      sheets.push({ path, before });
    }
  }
  return sheets;
}

async function onlyHere({ scope, text, uses }: Ask, classes: string[]): Promise<string[]> {
  if (scope === Scope.Class) {
    return classes;
  }
  const here = classes.filter((c) => usesOfPlain(text, c) === 1);
  if (!uses) {
    return here;
  }
  const counts = await Promise.all(here.map(uses));

  return here.filter((_, i) => counts[i] !== null && counts[i]! <= 1);
}

async function plainRule(ask: Ask): Promise<ModuleWritten> {
  const { text, css, viewport, scope, ruleName, media, within, at } = ask;
  const classes = ask.open.match(PLAIN_CLASS)?.[1].split(/\s+/).filter(Boolean) ?? [];
  const owned = await onlyHere(ask, classes);
  const sheets = await sheetsOf(ask);
  const declared = new Map(Object.entries(css));
  for (const { path, before } of sheets) {
    const selector = owned.map((c) => ruleSelector(before, c)).find(Boolean);
    if (selector) {
      return { ok: true, changes: [{ path, before, after: ruleInBody(before, ruleName(selector.slice(1)), declared, viewport, NO_INDENT, media, within) }] };
    }
  }

  const shared = classes.length > 0 && owned.length === 0;
  if (shared) {
    const holder = sheets.find(({ before }) => classes.some((c) => ruleSelector(before, c)));

    return plainNewClass(ask, (holder ?? sheets[0])?.path, classes);
  }

  const first = sheets[0];
  if (first && owned.length) {
    return { ok: true, changes: [{ path: first.path, before: first.before, after: ruleInBody(first.before, ruleName(owned[0]), declared, viewport, NO_INDENT, media, within) }] };
  }
  return { ok: false, reason: `${at.file}:${at.line}: className ${classes.length ? 'has no stylesheet to write to' : 'is not a plain string or CSS module class'}, not written`, at };
}

const importEnd = (text: string): string => {
  const ends = [...text.matchAll(IMPORT_END)].map((m) => m[1]);

  return ends.length > 0 && ends.every((end) => end === '') ? '' : ';';
};

async function plainNewClass(ask: Ask, sheetPath: string | undefined, kept: string[] = []): Promise<ModuleWritten> {
  const { read, at, text, open, start, end, css, viewport, ruleName, media, within } = ask;
  if (sheetPath === undefined) {
    return { ok: false, reason: `${at.file}:${at.line}: className has no stylesheet to write to, not written`, at };
  }
  const before = (await read(sheetPath)) ?? '';
  const tag = open.match(TAG_NAME)![1];
  const base = freshClassBase(at.file, tag);
  const name = freeName(before, base);
  const closing = open.endsWith('/>') ? open.length - 2 : open.length - 1;
  const classAttr = ` className="${[...kept, name].join(' ')}"`;
  const tagged = kept.length ? open.replace(PLAIN_CLASS, classAttr) : `${open.slice(0, closing).trimEnd()}${classAttr}${open.slice(closing)}`;

  return {
    ok: true,
    changes: [
      { path: at.file, before: text, after: text.slice(0, start) + tagged + text.slice(end + 1) },
      { path: sheetPath, before, after: ruleInBody(before, ruleName(name), new Map(Object.entries(css)), viewport, NO_INDENT, media, within) }
    ]
  };
}

const ownOf = (names: string[], base: string) => names.find((n) => n === base || new RegExp(`^${base}\\d+$`).test(n));

const classAttr = (binding: string, names: string[]) =>
  names.length === 1 ? ` className={${binding}.${names[0]}}` : ` className={\`${names.map((n) => `\${${binding}.${n}}`).join(' ')}\`}`;

enum ClassKind {
  Module = 'module',
  Plain = 'plain',
  None = 'none'
}

const CLASS_WRITERS: Record<ClassKind, (ask: Ask) => Promise<ModuleWritten>> = {
  [ClassKind.Module]: moduleRule,
  [ClassKind.None]: moduleRule,
  [ClassKind.Plain]: plainRule
};

function kindOf(open: string): ClassKind {
  if (usedClasses(open)) {
    return ClassKind.Module;
  }
  return CLASS_ANY.test(open) ? ClassKind.Plain : ClassKind.None;
}

export async function cssModuleRule(read: ReadFile, at: LiveAt, css: Css, viewport?: number, scope = Scope.Element, inner?: string, state = ElementState.Default, media?: string | null, within?: string | null, uses?: ClassUses): Promise<ModuleWritten> {
  const ruleName = (name: string) => `${name}${pseudoOf(state)}${inner ? ` ${inner}` : ''}`;
  const source = await read(at.file);
  const start = source === null ? -1 : offsetOf(source, at);
  const end = start < 0 || source![start] !== '<' ? -1 : openTagEnd(source!, start);
  if (end < 0) {
    return { ok: false, reason: `${at.file}:${at.line}: ${UNTRACKED_ELEMENT}` };
  }

  const text = source!;
  const open = text.slice(start, end + 1);
  return CLASS_WRITERS[kindOf(open)]({ read, at, text, open, start, end, css, viewport, scope, ruleName, media, within, uses });
}

async function moduleRule(ask: Ask): Promise<ModuleWritten> {
  const { read, at, text, open, start, end, css, viewport, scope, ruleName, media } = ask;
  const moduleWithin = ask.within ? `:global(${ask.within})` : null;
  const used = usedClasses(open);

  const imported = text.match(MODULE_IMPORT);
  const plainSheet = [...text.matchAll(PLAIN_IMPORT)].map((m) => joinPath(dirOf(at.file), m[1]))[0];
  if (!imported && !used && plainSheet && (await read(plainSheet)) !== null) {
    return plainNewClass(ask, plainSheet);
  }

  const binding = imported?.[1] ?? MODULE_NAME;
  const modulePath = imported ? joinPath(dirOf(at.file), imported[2]) : `${dirOf(at.file)}${baseOf(at.file)}.module.css`;
  const before = (await read(modulePath)) ?? '';
  const declared = new Map(Object.entries(css));
  const tag = open.match(TAG_NAME)![1];
  const base = freshClassBase(at.file, tag);
  const names = used?.names ?? [];
  const ruled = (name: string) => hasRule(before, `.${name}`) && usesOfModule(text, binding, name) === 1;
  const kept = scope === Scope.Class ? names[0] : (ownOf(names, base) ?? names.find(ruled));

  if (kept) {
    return { ok: true, changes: [{ path: modulePath, before, after: ruleInBody(before, ruleName(kept), declared, viewport, NO_INDENT, media, moduleWithin) }] };
  }

  const name = freeName(before, base);
  const attr = classAttr(binding, [...names, name]);
  const closing = open.endsWith('/>') ? open.length - 2 : open.length - 1;
  const tagged = used ? open.replace(used.attr, attr) : `${open.slice(0, closing).trimEnd()}${attr}${open.slice(closing)}`;
  let after = text.slice(0, start) + tagged + text.slice(end + 1);
  if (!imported) {
    after = `import ${binding} from './${baseOf(at.file)}.module.css'${importEnd(text)}\n${after}`;
  }
  return {
    ok: true,
    changes: [
      { path: at.file, before: text, after },
      { path: modulePath, before, after: ruleInBody(before, ruleName(name), declared, viewport, NO_INDENT, media, moduleWithin) }
    ]
  };
}
