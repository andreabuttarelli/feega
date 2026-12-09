import { Outcome, referenceOf, resolveReference, type Found, type Reference, type Resolution, type Where } from './i18n-resolve';

export enum ExpressionKind {
  Message = 'message',
  Computed = 'computed'
}

export type Child = { raw: string; kind: ExpressionKind; references: Reference[] };

type Finder = (body: string, source: string) => Reference[];

const TAG = /<[^>]*>/g;
const BLOCK_START = /^[#:/@]/;
const LOOKUP_CALL = /^(?<name>[A-Za-z_$][\w$]*)\[[^\]]+\]\(\s*\)$/;
const ARROW = /^\(\s*\)\s*=>\s*/;
const BARE_MESSAGE = /^m\.\w+$/;
const SPACES = /\s+/g;
const OPENERS = '({[';
const CLOSERS = ')}]';

const collapse = (text: string) => text.replace(SPACES, ' ').trim();

function groupEnd(text: string, open: number): number {
  let depth = 0;
  for (let at = open; at < text.length; at += 1) {
    depth += OPENERS.includes(text[at]) ? 1 : CLOSERS.includes(text[at]) ? -1 : 0;
    if (depth === 0) {
      return at;
    }
  }

  return -1;
}

function expressionsOf(inner: string): string[] {
  const text = inner.replace(TAG, ' ');
  const out: string[] = [];
  let at = text.indexOf('{');
  while (at >= 0) {
    const end = groupEnd(text, at);
    if (end < 0) {
      break;
    }
    const body = text.slice(at + 1, end).trim();
    BLOCK_START.test(body) || out.push(body);
    at = text.indexOf('{', end + 1);
  }

  return out;
}

function entriesOf(body: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let at = 0; at <= body.length; at += 1) {
    depth += OPENERS.includes(body[at]) ? 1 : CLOSERS.includes(body[at]) ? -1 : 0;
    if (at === body.length || (body[at] === ',' && depth === 0)) {
      out.push(body.slice(from, at));
      from = at + 1;
    }
  }

  return out.filter((entry) => entry.trim());
}

function valueOfEntry(entry: string): string {
  const colon = entry.indexOf(':');

  return entry.slice(colon + 1).trim().replace(ARROW, '');
}

function recordBody(source: string, name: string): string | null {
  const head = new RegExp(`\\b(?:const|let|var)\\s+${name.replace(/\$/g, '\\$')}\\s*(?::[^\\n]*?)?=\\s*\\{`).exec(source);
  if (!head) {
    return null;
  }
  const open = head.index + head[0].length - 1;

  return source.slice(open + 1, groupEnd(source, open));
}

const direct: Finder = (body, source) => {
  const reference = referenceOf(`{${body}}`, source);

  return reference ? [reference] : [];
};

const lookup: Finder = (body, source) => {
  const name = LOOKUP_CALL.exec(body)?.groups?.name;
  const record = name ? recordBody(source, name) : null;
  const values = record === null ? [] : entriesOf(record).map((entry) => valueOfEntry(entry));
  const references = values.map((value) => direct(BARE_MESSAGE.test(value) ? `${value}()` : value, source)[0]);

  return references.length && references.every(Boolean) ? references : [];
};

const FINDERS: Finder[] = [direct, lookup];

function classify(body: string, source: string): Child {
  for (const find of FINDERS) {
    const references = find(body, source);
    if (references.length) {
      return { raw: body, kind: ExpressionKind.Message, references };
    }
  }

  return { raw: body, kind: ExpressionKind.Computed, references: [] };
}

export const childrenOf = (inner: string, source: string): Child[] => expressionsOf(inner).map((body) => classify(body, source));

const shown = (found: Resolution): found is Found => found.outcome === Outcome.Found;

export function resolveText(inner: string, source: string, dom: string, where: Where): Resolution {
  const messages = childrenOf(inner, source).filter((child) => child.kind === ExpressionKind.Message);
  if (messages.length !== 1) {
    return { outcome: Outcome.NotTranslated };
  }
  const { references } = messages[0];
  const resolved = references.map((reference) => resolveReference(reference, where));
  if (references.length === 1) {
    return resolved[0];
  }
  const known = resolved.find((one) => one.outcome !== Outcome.NotTranslated);
  if (!known || known.outcome === Outcome.NotTranslated) {
    return { outcome: Outcome.NotTranslated };
  }
  const text = collapse(dom);
  const hits = resolved.filter(shown).filter((one) => text.includes(collapse(one.value)));
  if (hits.length === 1) {
    return hits[0];
  }
  if (hits.length > 1) {
    return { outcome: Outcome.Ambiguous, keys: hits.map((hit) => hit.key), locales: hits[0].locales, hint: `Several messages show this text: ${hits.map((hit) => hit.key).join(', ')}` };
  }

  return { outcome: Outcome.Missing, key: references[0].key, locales: 'locales' in known ? known.locales : [], hint: `No message of ${references.map((reference) => reference.key).join(', ')} shows "${text}"` };
}

export function valueAround(dom: string, current: string, next: string): string | null {
  const text = collapse(dom);
  if (text === collapse(current)) {
    return next;
  }
  const at = text.indexOf(collapse(current));
  if (at < 0) {
    return null;
  }
  const before = text.slice(0, at);
  const after = text.slice(at + collapse(current).length);
  const value = collapse(next);

  return value.startsWith(before) && value.endsWith(after) && value.length >= before.length + after.length ? value.slice(before.length, value.length - after.length) : null;
}
