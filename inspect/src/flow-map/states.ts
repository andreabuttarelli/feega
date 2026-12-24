import { blanked } from './refs';
import { StateKind, type StateLabel } from './types';

export type Found = { states: StateLabel[]; more: number };

type Branch = { cond: string; start: number; end: number };
type Block = { type: string; branches: Branch[] };

const TOKEN = /\{(#if|:else if|:else|\/if|#each|\/each|#await|:then|:catch|\/await)\b([^}]*)\}/g;
const TEXT_NODE = />\s*([A-Za-z][^<>{}\n]{2,70}?)\s*</;
const EMPTY = /(!\s*[\w$.?]+\??\.length\b)|(\.length\s*(===?|<|<=)\s*[01]\b)|\bisEmpty\b|\.length\s*==\s*0/;
const FILLED = /(^[\w$.?]+\??\.length$)|(\.length\s*(>|!==?)\s*0)|(\.length\s*>=\s*1)/;
const SIGNED_OUT = /!\s*(\$?page\.data\.|data\.)?(user|session|userId|account)\b|\bsignedOut\b/;
const POSITIVE: { kind: StateKind; pattern: RegExp }[] = [
  { kind: StateKind.NotFound, pattern: /\b404\b|\bnotFound\b|not.?found/i },
  { kind: StateKind.Loading, pattern: /\b(loading|isLoading|pending|fetching)\b/i },
  { kind: StateKind.Limit, pattern: /(limit|quota|exceed|upgrade|credits?\b|trial)/i },
  { kind: StateKind.Error, pattern: /\b(error|err|failed|failure)\b|form\??\.(message|error)/i }
];
const FAIL = /\bfail\(\s*\d+\s*,\s*\{([^}]*)\}/g;
const ERROR_CALL = /\berror\(\s*(\d{3})\s*,\s*(['"`])((?:(?!\2).)+)\2/g;
const RETURNED = /\breturn\s*\{[^}]*?\b(?:error|message)\s*:\s*(['"`])((?:(?!\1).)+)\1/g;
const STRING_VALUE = /\b(?:message|error)\s*:\s*(['"`])((?:(?!\1).)+)\1/g;
const MAX_LABEL = 70;

export const firstText = (source: string): string | null => TEXT_NODE.exec(source)?.[1].replace(/\s+/g, ' ') ?? null;

const lineAt =(text: string, index: number): number => text.slice(0, index).split('\n').length;

function blocksOf(text: string): Block[] {
  const stack: Block[] = [];
  const done: Block[] = [];

  for (const match of text.matchAll(TOKEN)) {
    const [token, name, cond] = match;
    const at = match.index;
    const top = stack[stack.length - 1];
    if (name.startsWith('#')) {
      stack.push({ type: name.slice(1), branches: [{ cond: cond.trim(), start: at + token.length, end: -1 }] });
      continue;
    }
    if (!top) {
      continue;
    }
    top.branches[top.branches.length - 1].end = at;
    if (name.startsWith('/')) {
      done.push(stack.pop()!);
      continue;
    }
    top.branches.push({ cond: cond.trim(), start: at + token.length, end: -1 });
    top.branches[top.branches.length - 1].cond = name === ':else' ? '' : name === ':catch' ? ':catch' : cond.trim();
  }

  return done;
}

function textOf(text: string, branch: Branch): { text: string; line: number } | null {
  const whole = text.slice(branch.start, branch.end);
  const nested = whole.search(/\{[#:/]/);
  const body = nested < 0 ? whole : whole.slice(0, nested);
  const found = TEXT_NODE.exec(body);
  if (!found) {
    return null;
  }

  return { text: found[1].replace(/\s+/g, ' '), line: lineAt(text, branch.start + found.index) };
}

type Hit = { kind: StateKind; branch: Branch };

function hitsOf(block: Block): Hit[] {
  const [first, ...rest] = block.branches;
  if (block.type === 'each') {
    return rest.map((branch) => ({ kind: StateKind.Empty, branch }));
  }
  if (block.type === 'await') {
    return [{ kind: StateKind.Loading, branch: first }, ...rest.filter((branch) => branch.cond === ':catch').map((branch) => ({ kind: StateKind.Error, branch }))];
  }

  return block.branches.flatMap((branch, i) => hitsOfIf(branch, block.branches[i + 1]));
}

function hitsOfIf(branch: Branch, next: Branch | undefined): Hit[] {
  const cond = branch.cond;
  if (cond === '') {
    return [];
  }
  if (EMPTY.test(cond)) {
    return [{ kind: StateKind.Empty, branch }];
  }
  if (FILLED.test(cond) && next && next.cond === '') {
    return [{ kind: StateKind.Empty, branch: next }];
  }
  if (SIGNED_OUT.test(cond)) {
    return [{ kind: StateKind.SignedOut, branch }];
  }
  const kind = POSITIVE.find((one) => one.pattern.test(cond))?.kind;
  if (!kind) {
    return [];
  }
  const negated = /^\s*!/.test(cond);

  return negated ? (next && next.cond === '' ? [{ kind, branch: next }] : []) : [{ kind, branch }];
}

export function templateStates(file: string, source: string): Found {
  const text = blanked(source);
  const states: StateLabel[] = [];
  let more = 0;

  for (const block of blocksOf(text)) {
    for (const { kind, branch } of hitsOf(block)) {
      const named = textOf(text, branch);
      if (named) {
        states.push({ kind, text: named.text, file, line: named.line });
      } else {
        more++;
      }
    }
  }

  return { states, more };
}

const clean = (value: string): string | null => {
  const words = value.trim();

  return words.length >= 3 && words.length <= MAX_LABEL && !/[${}]/.test(words) && /[A-Za-z]/.test(words) ? words : null;
};

export function serverStates(file: string, source: string): StateLabel[] {
  const text = blanked(source);
  const states: StateLabel[] = [];
  const add = (kind: StateKind, value: string, index: number) => {
    const label = clean(value);
    label && states.push({ kind, text: label, file, line: lineAt(text, index) });
  };

  for (const match of text.matchAll(FAIL)) {
    for (const value of match[1].matchAll(STRING_VALUE)) {
      add(StateKind.Error, value[2], match.index);
    }
  }
  for (const match of text.matchAll(ERROR_CALL)) {
    add(match[1] === '404' ? StateKind.NotFound : StateKind.Error, match[3], match.index);
  }
  for (const match of text.matchAll(RETURNED)) {
    add(StateKind.Error, match[2], match.index);
  }

  return states;
}

export function mergedStates(parts: Found[]): Found {
  const seen = new Set<string>();
  const states: StateLabel[] = [];
  for (const state of parts.flatMap((part) => part.states)) {
    const key = `${state.kind}|${state.text.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      states.push(state);
    }
  }

  return { states, more: parts.reduce((sum, part) => sum + part.more, 0) };
}
