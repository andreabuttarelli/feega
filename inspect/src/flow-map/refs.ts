import { EdgeKind, type RawRef } from './types';

export const HOLE = '\u0001';

const COMMENTS = /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|(?<=^|[\s;{}(,])\/\/.*$/gm;
const NON_NEWLINE = /[^\n]/g;
const ASSET = /\.[a-z0-9]{2,5}$/i;
const QUOTES = new Set(['"', "'", '`']);
const BASE_NAME = /^\$?\{[\w.]*(base|origin|url|host|site|domain)[\w.]*\}/i;
const WRAPPERS = /^(?:resolve|resolveRoute|route|localizeHref|withBase|href)\(\s*/;
const MAX_TEXT = 40;

export const blanked = (source: string): string => source.replace(COMMENTS, (comment) => comment.replace(NON_NEWLINE, ' '));

const lineAt = (text: string, index: number): number => text.slice(0, index).split('\n').length;

function closing(text: string, open: number): number {
  let depth = 0;
  for (let at = open; at < text.length; at++) {
    depth += text[at] === '{' ? 1 : 0;
    depth -= text[at] === '}' ? 1 : 0;
    if (depth === 0) {
      return at;
    }
  }

  return text.length - 1;
}

function holes(content: string): string {
  let out = '';
  for (let at = 0; at < content.length; at++) {
    const brace = content[at] === '{' ? at : content[at] === '$' && content[at + 1] === '{' ? at + 1 : -1;
    if (brace < 0) {
      out += content[at];
      continue;
    }
    const end = closing(content, brace);
    out += HOLE;
    at = end;
  }

  return out;
}

type Literal = { value: string; end: number };

function literalAt(text: string, from: number): Literal | null {
  const quote = text[from];
  if (!QUOTES.has(quote)) {
    return null;
  }
  let at = from + 1;
  while (at < text.length && text[at] !== quote && text[at] !== '\n') {
    at += text[at] === '\\' ? 2 : 1;
  }
  if (text[at] !== quote) {
    return null;
  }
  const raw = text.slice(from + 1, at).replace(BASE_NAME, '');

  return { value: holes(raw), end: at + 1 };
}

function pathOf(value: string): string | null {
  const bare = value.replace(/[?#].*$/, '');
  if (!bare.startsWith('/') || bare.startsWith('//') || ASSET.test(bare)) {
    return null;
  }
  const trimmed = bare.length > 1 ? bare.replace(/\/$/, '') : bare;

  return trimmed === '' ? '/' : trimmed;
}

const skip = (text: string, at: number): number => {
  let next = at;
  while (/\s/.test(text[next] ?? '')) {
    next++;
  }

  return next;
}

function valueAfter(text: string, from: number): Literal | null {
  let at = skip(text, from);
  if (text[at] === '{') {
    at = skip(text, at + 1);
  }
  const wrapper = WRAPPERS.exec(text.slice(at));
  if (wrapper) {
    at += wrapper[0].length;
  }

  return literalAt(text, at);
}

function textAfter(text: string, from: number): string | null {
  const open = text.indexOf('>', from);
  const close = text.indexOf('<', open + 1);
  if (open < 0 || close < 0 || open - from > 300) {
    return null;
  }
  const words = text.slice(open + 1, close).replace(/\s+/g, ' ').trim();

  return words.length >= 2 && words.length <= MAX_TEXT && !/[{}]/.test(words) ? words : null;
}

const insideFormTag = (text: string, at: number): boolean => /^<form\b/i.test(text.slice(text.lastIndexOf('<', at)));

const ATTRIBUTE = /\b(href|to|action|formaction)\s*=\s*/g;
const CALL = /\b(goto|redirect|permanentRedirect|navigate|push|replace|assign)\(\s*(?:\d{3}\s*,\s*)?(?:new URL\(\s*)?/g;
const LOCATION_SET = /\b(?:window\.)?location(?:\.href)?\s*=\s*(?!=)/g;
const LOCATION_HEADER = /\b[Ll]ocation['"]?\s*:\s*/g;
const TERNARY_REACH = 220;
const TERNARY_BRANCH = /[?:]\s*(['"`])[^'"`]*\1/g;
const OBJECT_HREF = /\bhref\s*:\s*/g;
const LABEL = /\blabel\s*:\s*(['"`])([^'"`]{2,40})\1/;
const MARKDOWN =/\]\(((?:\/)[^)\s]*)\)/g;

const CALL_KIND: Record<string, EdgeKind> = { goto: EdgeKind.Goto, navigate: EdgeKind.Goto, push: EdgeKind.Goto, replace: EdgeKind.Goto, assign: EdgeKind.Goto, redirect: EdgeKind.Redirect, permanentRedirect: EdgeKind.Redirect };

type Found = { value: string; kind: EdgeKind; at: number; end: number; text: string | null };

function attributes(text: string): Found[] {
  const found: Found[] = [];
  for (const match of text.matchAll(ATTRIBUTE)) {
    const literal = valueAfter(text, match.index + match[0].length);
    if (!literal) {
      continue;
    }
    const isForm = match[1] === 'action' || match[1] === 'formaction';
    if (isForm && !insideFormTag(text, match.index) && match[1] === 'action') {
      continue;
    }
    found.push({ value: literal.value, kind: isForm ? EdgeKind.Form : EdgeKind.Link, at: match.index, end: literal.end, text: isForm ? null : textAfter(text, literal.end) });
  }

  for (const match of text.matchAll(OBJECT_HREF)) {
    const literal = valueAfter(text, match.index + match[0].length);
    const label = LABEL.exec(text.slice(literal?.end ?? 0, (literal?.end ?? 0) + 120))?.[2] ?? null;
    literal && found.push({ value: literal.value, kind: EdgeKind.Link, at: match.index, end: literal.end, text: label });
  }

  return found;
}

function calls(text: string): Found[] {
  const found: Found[] = [];
  for (const match of text.matchAll(CALL)) {
    const from = match.index + match[0].length;
    const literal = valueAfter(text, from);
    if (literal) {
      found.push({ value: literal.value, kind: CALL_KIND[match[1]], at: match.index, end: literal.end, text: null });
      continue;
    }
    for (const branch of text.slice(from, from + TERNARY_REACH).split('\n')[0].matchAll(TERNARY_BRANCH)) {
      const inner = valueAfter(branch[0], 1);
      inner && found.push({ value: inner.value, kind: CALL_KIND[match[1]], at: match.index + branch.index, end: from, text: null });
    }
  }
  for (const match of text.matchAll(LOCATION_SET)) {
    const literal = valueAfter(text, match.index + match[0].length);
    literal && found.push({ value: literal.value, kind: EdgeKind.Goto, at: match.index, end: literal.end, text: null });
  }
  for (const match of text.matchAll(LOCATION_HEADER)) {
    const literal = valueAfter(text, match.index + match[0].length);
    literal && found.push({ value: literal.value, kind: EdgeKind.Redirect, at: match.index, end: literal.end, text: null });
  }

  return found;
}

function markdown(text: string): Found[] {
  return [...text.matchAll(MARKDOWN)].map((match) => ({ value: match[1], kind: EdgeKind.Link, at: match.index, end: match.index + match[0].length, text: null }));
}

export function refsOf(file: string, source: string): RawRef[] {
  const text = blanked(source);
  const seen = new Set<string>();
  const refs: RawRef[] = [];

  for (const found of [...attributes(text), ...calls(text), ...markdown(text)]) {
    const to = pathOf(found.value);
    const key = `${found.kind}|${found.at}`;
    if (to === null || seen.has(key)) {
      continue;
    }
    seen.add(key);
    refs.push({ to, kind: found.kind, line: lineAt(text, found.at), file, text: found.text });
  }

  return refs.sort((a, b) => a.line - b.line);
}

const OUTSIDE_KEY = /\b(successUrl|success_url|cancelUrl|cancel_url|returnUrl|return_url|redirectTo|emailRedirectTo|redirect_to)\s*[:=]\s*/g;
const MAIL_KEY = /redirect/i;
const NEXT_PARAM = /[?&]next=(\/[^&]*)/;

export type OutsideRef = RawRef & { mail: boolean };

export function outsideRefs(file: string, source: string): OutsideRef[] {
  const text = blanked(source);
  const refs: OutsideRef[] = [];

  for (const match of text.matchAll(OUTSIDE_KEY)) {
    const literal = valueAfter(text, match.index + match[0].length);
    if (!literal) {
      continue;
    }
    const mail = MAIL_KEY.test(match[1]);
    const next = NEXT_PARAM.exec(literal.value)?.[1];
    const to = pathOf(next ?? literal.value);
    to !== null && refs.push({ to, kind: EdgeKind.Redirect, line: lineAt(text, match.index), file, text: null, mail });
  }

  return refs;
}
