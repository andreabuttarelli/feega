export type Wrapper = {
  shown: (text: string) => string;
  stored: (typed: string, was: string | undefined, current: string) => string;
};

export type WrapperCall = { argument: string; offset: number; wrapper: Wrapper };

export const PLAIN: Wrapper = { shown: (text) => text, stored: (typed) => typed };

function keepingUntouched(shown: (text: string) => string): Wrapper {
  return {
    shown,
    stored(typed, was, current) {
      const displayed = shown(current);
      if (was === undefined || displayed.length !== was.length || displayed.toLowerCase() !== was.toLowerCase()) {
        return typed;
      }
      let prefix = 0;
      while (prefix < was.length && prefix < typed.length && was[prefix] === typed[prefix]) {
        prefix++;
      }
      let suffix = 0;
      while (suffix < was.length - prefix && suffix < typed.length - prefix && was[was.length - 1 - suffix] === typed[typed.length - 1 - suffix]) {
        suffix++;
      }

      return current.slice(0, prefix) + typed.slice(prefix, typed.length - suffix) + current.slice(current.length - suffix);
    }
  };
}

const lowered = keepingUntouched((text) => text.toLowerCase());
const uppered = keepingUntouched((text) => text.toUpperCase());
const capitalized = keepingUntouched((text) => text.charAt(0).toUpperCase() + text.slice(1));

const WRAPPERS: { names: string[]; wrapper: Wrapper }[] = [
  { names: ['lower', 'lowercase', 'lowerCase', 'toLowerCase', 'toLower'], wrapper: lowered },
  { names: ['upper', 'uppercase', 'upperCase', 'toUpperCase', 'toUpper'], wrapper: uppered },
  { names: ['capitalize', 'capitalise', 'ucfirst', 'upperFirst'], wrapper: capitalized }
];

const LOOKUP_CALLS = new Set(['t', 'tr', 'trans', 'translate', 'gettext', 'msg', 'formatMessage', 'i18n', '_', '__', '$_', '$t', '$format']);

const wrapperNamed = (name: string): Wrapper | null => {
  if (LOOKUP_CALLS.has(name)) {
    return null;
  }

  return WRAPPERS.find((row) => row.names.includes(name))?.wrapper ?? PLAIN;
};

const CALL_HEAD = /^([A-Za-z_$][\w$]*)\(/;
const QUOTES = new Set(['"', "'", '`']);
const OPENERS = '([{';
const CLOSERS = ')]}';
const ARGUMENT_SEPARATOR = ',';

function bodyOf(expression: string): { text: string; offset: number } {
  const trimmed = expression.trim();
  const lead = expression.length - expression.trimStart().length;
  const double = trimmed.startsWith('{{') && trimmed.endsWith('}}');
  const braced = double || (trimmed.startsWith('{') && trimmed.endsWith('}'));
  const edge = double ? 2 : braced ? 1 : 0;
  const inner = braced ? trimmed.slice(edge, trimmed.length - edge) : trimmed;
  const gap = inner.length - inner.trimStart().length;

  return { text: inner.trim(), offset: lead + edge + gap };
}

function argumentsEnd(text: string, open: number): { end: number; separators: number } | null {
  let depth = 0;
  let quote = '';
  let separators = 0;
  for (let at = open; at < text.length; at++) {
    const char = text[at];
    if (quote) {
      at += char === '\\' ? 1 : 0;
      quote = char === quote ? '' : quote;
      continue;
    }
    if (QUOTES.has(char)) {
      quote = char;
      continue;
    }
    depth += OPENERS.includes(char) ? 1 : CLOSERS.includes(char) ? -1 : 0;
    separators += depth === 1 && char === ARGUMENT_SEPARATOR ? 1 : 0;
    if (depth === 0) {
      return { end: at, separators };
    }
  }

  return null;
}

export function unwrapCall(expression: string): WrapperCall | null {
  const { text, offset } = bodyOf(expression);
  const head = CALL_HEAD.exec(text);
  const wrapper = head ? wrapperNamed(head[1]) : null;
  if (!head || !wrapper) {
    return null;
  }
  const open = head[0].length - 1;
  const closing = argumentsEnd(text, open);
  if (!closing || closing.end !== text.length - 1 || closing.separators > 0) {
    return null;
  }
  const raw = text.slice(open + 1, closing.end);
  const argument = raw.trim();

  return argument ? { argument, offset: offset + open + 1 + (raw.length - raw.trimStart().length), wrapper } : null;
}
