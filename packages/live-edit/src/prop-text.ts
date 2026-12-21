import { componentAt } from './call-site-text';
import { offsetOf, openTagEnd, type LiveAt } from './class-patch';
import type { FileChange, ReadFile } from './files';
import { literalChange, literalOf, marked, type LiteralWritten } from './literal-text';
import { attributesOf, Delimiter, locationOf, type Attribute } from './open-tag';
import { syntaxOf } from './prop-syntax';
import { baseOf, escaped, kebab } from './usage-tag';

type Site = { at: LiveAt; shown: string; change: (value: string) => FileChange };

const SHOWN_NAME = /^\s*(?:\{\{\s*|\{\s*)(props\.)?([A-Za-z_$][\w$]*)\s*(?:\}\}|\})\s*$/;
const TAG_NAME = /^<([a-zA-Z][\w.-]*)/;
const REACT_PARAMETERS = /(?:function\s+[A-Z]\w*\s*\(|(?:const|let)\s+[A-Z]\w*\s*(?::[^=]+)?=\s*(?:\w+\()?\(?)\s*\{/g;
const DESTRUCTURE = /(?:let|const)\s*\{/g;
const PROPS_SOURCE = /^(?:\s*:[\s\S]{0,400}?)?\s*=\s*(?:\$props\(\)|Astro\.props)/;
const EXPORTED_LET = /export\s+let\s+([A-Za-z_$][\w$]*)/g;
const DEFINE_PROPS = /defineProps\b/;
const DEFINE_PROPS_SPAN = 600;
const PART = /^([A-Za-z_$][\w$]*)\s*(?::\s*([A-Za-z_$][\w$]*))?\s*(?:=[\s\S]*)?$/;
const BOUND_NAME = /^(?::|v-bind:)/;
const OPENERS = '([{<';
const CLOSERS = ')]}>';
const QUOTES = new Set(['"', "'", '`']);
const COMMA = ',';
const JSX_FILE = /\.([tj]sx|m?js)$/;
const ENTITY_OR_BRACE = /[&{}]/;

enum Quoting {
  Literal = 'literal',
  Expression = 'expression'
}

const collapse = (text: string) => text.trim().replace(/\s+/g, ' ');

function groupAt(text: string, open: number): string {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    if (depth === 0) {
      return text.slice(open + 1, i);
    }
  }
  return '';
}

function partsOf(group: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let i = 0; i < group.length; i++) {
    const ch = group[i];
    if (quote) {
      quote = ch === quote && group[i - 1] !== '\\' ? '' : quote;
      continue;
    }
    if (QUOTES.has(ch)) {
      quote = ch;
      continue;
    }
    depth += OPENERS.includes(ch) ? 1 : CLOSERS.includes(ch) ? -1 : 0;
    if (ch === COMMA && depth === 0) {
      parts.push(group.slice(from, i));
      from = i + 1;
    }
  }
  return [...parts, group.slice(from)].map((part) => part.trim()).filter(Boolean);
}

function destructured(group: string, local: string): string | null {
  for (const part of partsOf(group)) {
    const found = part.match(PART);
    if (found && (found[2] ?? found[1]) === local) {
      return found[1];
    }
  }
  return null;
}

function reactProp(text: string, local: string): string | null {
  for (const found of text.matchAll(REACT_PARAMETERS)) {
    const prop = destructured(groupAt(text, found.index + found[0].length - 1), local);
    if (prop) {
      return prop;
    }
  }
  return null;
}

function runtimeProp(text: string, local: string): string | null {
  for (const found of text.matchAll(DESTRUCTURE)) {
    const open = found.index + found[0].length - 1;
    const group = groupAt(text, open);
    const after = text.slice(open + group.length + 2);
    const prop = PROPS_SOURCE.test(after) ? destructured(group, local) : null;
    if (prop) {
      return prop;
    }
  }
  return null;
}

function exportedProp(text: string, local: string): string | null {
  return [...text.matchAll(EXPORTED_LET)].some((found) => found[1] === local) ? local : null;
}

function definedProp(text: string, local: string): string | null {
  const start = text.search(DEFINE_PROPS);
  if (start < 0) {
    return null;
  }
  return new RegExp(`\\b${escaped(local)}\\b`).test(text.slice(start, start + DEFINE_PROPS_SPAN)) ? local : null;
}

function propOf(file: string, text: string, local: string): string | null {
  const readers = JSX_FILE.test(file) ? [reactProp] : [runtimeProp, exportedProp, definedProp];
  for (const read of readers) {
    const prop = read(text, local);
    if (prop) {
      return prop;
    }
  }
  return null;
}

function tagOf(file: string, text: string, start: number): string | null {
  if (!JSX_FILE.test(file)) {
    return baseOf(file);
  }
  return componentAt(text, start);
}

const attributeValue = (value: string, quote: string) => value.replace(/&/g, '&amp;').split(quote).join(quote === '"' ? '&quot;' : '&#39;').replace(/\u0000/g, ' ');

function quotedSite(text: string, file: string, at: LiveAt, attribute: Attribute): Site | null {
  const value = attribute.value ?? '';
  const quote = attribute.delimiter;
  if (ENTITY_OR_BRACE.test(value) || (quote !== Delimiter.Double && quote !== Delimiter.Single)) {
    return null;
  }

  return {
    at,
    shown: value,
    change: (typed) => ({ path: file, before: text, after: text.slice(0, attribute.valueStart) + attributeValue(marked(typed), quote) + text.slice(attribute.valueEnd) })
  };
}

async function boundSite(read: ReadFile, text: string, at: LiveAt, attribute: Attribute, was: string | undefined, instance?: number): Promise<Site | null> {
  const shorthand = attribute.delimiter === Delimiter.Shorthand;
  const expression = shorthand ? attribute.name : (attribute.value ?? '');
  const origin = shorthand ? attribute.start : attribute.valueStart - 1;
  const found = await literalOf(read, at, text, `{${expression}}`, origin, instance);
  if (!found || 'reason' in found) {
    return null;
  }

  const { literal, wrapper } = found;
  return { at, shown: wrapper.shown(literal.value), change: (typed) => literalChange(literal, wrapper.stored(marked(typed.trim()), was, literal.value)) };
}

const quotingOf = (attribute: Attribute): Quoting => (BOUND_NAME.test(attribute.name) || attribute.delimiter === Delimiter.Brace || attribute.delimiter === Delimiter.Shorthand ? Quoting.Expression : Quoting.Literal);

async function sitesIn(read: ReadFile, file: string, tag: string, prop: string, was: string | undefined, instance?: number): Promise<Site[]> {
  const text = await read(file);
  const syntax = syntaxOf(file);
  if (text === null || !syntax) {
    return [];
  }

  const names = [...new Set([tag, kebab(tag)])].map(escaped).join('|');
  const bindings = syntax.bindings(prop);
  const sites: Site[] = [];
  for (const found of text.matchAll(new RegExp(`<(?:${names})(?=[\\s/>])`, 'g'))) {
    const attribute = attributesOf(text, found.index).find((a) => bindings.includes(a.name) || (a.delimiter === Delimiter.Shorthand && a.name === prop));
    if (!attribute) {
      continue;
    }

    const at = locationOf(text, found.index, file);
    const site = quotingOf(attribute) === Quoting.Literal ? quotedSite(text, file, at, attribute) : await boundSite(read, text, at, attribute, was, instance);
    if (site && (was === undefined || collapse(site.shown) === collapse(was))) {
      sites.push(site);
    }
  }
  return sites;
}

export async function propText(read: ReadFile, usersOf: () => Promise<string[]>, at: LiveAt, value: string, was: string | undefined, instance?: number): Promise<LiteralWritten | null> {
  const source = await read(at.file);
  const start = source === null ? -1 : offsetOf(source, at);
  const end = start < 0 || source![start] !== '<' ? -1 : openTagEnd(source!, start);
  const name = end < 0 ? null : source!.slice(start).match(TAG_NAME)?.[1];
  const close = name ? source!.indexOf(`</${name}>`, end) : -1;
  const shown = close < 0 ? null : source!.slice(end + 1, close).match(SHOWN_NAME);
  if (!shown) {
    return null;
  }

  const prop = shown[1] ? shown[2] : propOf(at.file, source!, shown[2]);
  const tag = prop ? tagOf(at.file, source!, start) : null;
  if (!prop || !tag) {
    return null;
  }

  const files = [...new Set([at.file, ...(await usersOf())])];
  const sites = (await Promise.all(files.map((file) => sitesIn(read, file, tag, prop, was, instance)))).flat();
  if (sites.length === 0) {
    return null;
  }
  if (sites.length > 1) {
    const where = sites.map((site) => `${site.at.file}:${site.at.line}`).join(', ');
    return { ok: false, reason: `This text is written in ${sites.length} places (${where}). Edit it in one of them.` };
  }

  return { ok: true, changes: [sites[0].change(value)] };
}
