import { NEAR_DELTA, distance } from './colour-distance';
import type { Sheet } from './css-tokens';
import { Kind, blanked, offsetOf, placer, scanDesign, spliced, stylesIn, type Splice } from './design-system';
import type { Planned } from './edit-many';
import type { ReadFile } from './files';
import { colourOf } from './token-colour';

export type Exception = { file: string; context: string; literal: string };

export type Occurrence = { token: string; file: string; line: number; col: number; text: string; literal: string; context: string; replacement: string };

export type UnlinkedStyle = { id: string; token: string; value: string; occurrences: Occurrence[] };

export type Drift = { styles: UnlinkedStyle[]; excepted: number };

enum Syntax {
  Css = 'css',
  Class = 'class'
}

type Style = { id: string; token: string; value: string; hex: string; utility: string | null };

type Found = { offset: number; text: string; literal: string; syntax: Syntax; prefix: string };

const ALPHA_TOLERANCE = 0.02;
const CONTEXT_MAX = 160;
const THEME_COLOUR = '--color-';
const MISSING_FILE = 'a file changed since the scan: reopen the panel';
const NOTHING_TO_LINK = 'nothing to link';

const MARKUP_FILE = /\.(svelte|vue|astro|html|jsx|tsx)$/;
const COLOUR_UTILITY = String.raw`(?:text|bg|border(?:-[trblxyse])?|fill|stroke|ring|outline|decoration|caret|accent|from|via|to|divide|placeholder|shadow)`;
const DECLARATION = /([\w-]+)\s*:\s*([^;{}]+)/g;
const HEX = /#[0-9a-f]{3,8}(?![\w-])/gi;
const FUNCTION = /\b(?:rgba?|hsla?|oklch)\([^()]*\)/gi;
const URL_BEFORE = /url\(\s*["']?$/i;
const STYLE_ATTRIBUTE = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const STYLE_OBJECT = /\bstyle\s*=\s*\{\{([\s\S]*?)\}\}/g;
const OBJECT_STRING = /([A-Za-z]\w*)\s*:\s*(["'`])((?:(?!\2)[^\\])*)\2/g;
const SVG_ATTRIBUTE = /\b(fill|stroke|stop-color|flood-color|lighting-color)\s*=\s*(["'])([^"']*)\2/g;
const CLASS_ARBITRARY = new RegExp(String.raw`(?<![\w[\]-])((?:[\w-]+:)*)(${COLOUR_UTILITY})-\[([^\]\s]+)\](?!/)`, 'g');
const CAPITALS = /[A-Z]/g;

const NAMED_COLOURS: Record<string, string> = {
  white: '#ffffff',
  black: '#000000',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  pink: '#ffc0cb',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  navy: '#000080',
  teal: '#008080',
  maroon: '#800000',
  olive: '#808000',
  lime: '#00ff00',
  aqua: '#00ffff',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  fuchsia: '#ff00ff',
  brown: '#a52a2a',
  gold: '#ffd700',
  indigo: '#4b0082',
  violet: '#ee82ee',
  coral: '#ff7f50',
  crimson: '#dc143c'
};

const NAMED = new RegExp(String.raw`(?<![\w#-])(${Object.keys(NAMED_COLOURS).join('|')})(?![\w-])`, 'gi');

const NAMED_PROPERTIES = new Set(['color', 'background', 'background-color', 'border', 'border-color', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline', 'outline-color', 'fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'box-shadow', 'text-shadow', 'caret-color', 'accent-color', 'text-decoration-color', 'column-rule-color']);

const REWRITES: Record<Syntax, (style: Style, prefix: string) => string> = {
  [Syntax.Css]: (style) => `var(${style.token})`,
  [Syntax.Class]: (style, prefix) => (style.utility ? `${prefix}${style.utility}` : `${prefix}[var(${style.token})]`)
};

const hexOf = (literal: string) => colourOf(literal) ?? NAMED_COLOURS[literal.toLowerCase()] ?? null;

const kebab = (key: string) => key.replace(CAPITALS, (c) => `-${c.toLowerCase()}`);

function literalsIn(value: string, property: string): { index: number; literal: string }[] {
  const patterns = NAMED_PROPERTIES.has(property) ? [HEX, FUNCTION, NAMED] : [HEX, FUNCTION];
  const found = patterns.flatMap((pattern) => [...value.matchAll(pattern)].map((m) => ({ index: m.index!, literal: m[0] })));

  return found.filter(({ index, literal }) => hexOf(literal) && !URL_BEFORE.test(value.slice(0, index))).sort((a, b) => a.index - b.index);
}

const cssFound = (value: string, property: string, at: number): Found[] =>
  literalsIn(value, property).map(({ index, literal }) => ({ offset: at + index, text: literal, literal, syntax: Syntax.Css, prefix: '' }));

export type Declaration = { property: string; value: string; offset: number };

function declarationsIn(css: string, base: number): Declaration[] {
  const found: Declaration[] = [];
  for (const m of blanked(css).matchAll(DECLARATION)) {
    if (!m[1].startsWith('--')) {
      found.push({ property: m[1], value: m[2], offset: base + m.index! + m[0].length - m[2].length });
    }
  }

  return found;
}

function inlineDeclarations(text: string): Declaration[] {
  const found: Declaration[] = [];
  for (const m of text.matchAll(STYLE_ATTRIBUTE)) {
    const value = m[1] ?? m[2];
    found.push(...declarationsIn(value, m.index! + m[0].indexOf(value)));
  }
  for (const m of text.matchAll(STYLE_OBJECT)) {
    const base = m.index! + m[0].indexOf(m[1]);
    for (const pair of m[1].matchAll(OBJECT_STRING)) {
      found.push({ property: kebab(pair[1]), value: pair[3], offset: base + pair.index! + pair[0].length - pair[3].length - 1 });
    }
  }

  return found;
}

export function declarationsOf(file: Sheet): Declaration[] {
  const styled = stylesIn(file.path, file.text).flatMap(({ offset, css }) => declarationsIn(css, offset));

  return MARKUP_FILE.test(file.path) ? [...styled, ...inlineDeclarations(file.text)] : styled;
}

const svgAttributes = (text: string): Found[] =>
  [...text.matchAll(SVG_ATTRIBUTE)].flatMap((m) => cssFound(m[3], m[1], m.index! + m[0].length - m[3].length - 1));

function arbitraryClasses(text: string): Found[] {
  const found: Found[] = [];
  for (const m of text.matchAll(CLASS_ARBITRARY)) {
    const inner = m[3].replace(/_/g, ' ');
    const [only] = literalsIn(inner, '');
    if (only && only.literal === inner) {
      found.push({ offset: m.index! + m[1].length, text: m[0].slice(m[1].length), literal: inner, syntax: Syntax.Class, prefix: `${m[2]}-` });
    }
  }

  return found;
}

function foundIn(file: Sheet): Found[] {
  const declared = declarationsOf(file).flatMap(({ property, value, offset }) => cssFound(value, property, offset));
  if (!MARKUP_FILE.test(file.path)) {
    return declared;
  }

  return [...declared, ...svgAttributes(file.text), ...arbitraryClasses(file.text)];
}

function stylesOf(files: Sheet[]): Style[] {
  const items = scanDesign(files).filter((item) => item.kind === Kind.Colour && item.token);

  return items.flatMap((item) => {
    const hex = colourOf(item.value);
    const name = item.token!.name;

    return hex ? [{ id: item.id, token: name, value: item.value, hex, utility: name.startsWith(THEME_COLOUR) ? name.slice(THEME_COLOUR.length) : null }] : [];
  });
}

function nearest(styles: Style[], hex: string): Style | null {
  const near = styles.map((style) => ({ style, ...distance(style.hex, hex) })).filter((d) => d.delta < NEAR_DELTA && d.alpha < ALPHA_TOLERANCE);

  return near.sort((a, b) => a.delta - b.delta)[0]?.style ?? null;
}

export const contextOf = (text: string, offset: number) => {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  const end = text.indexOf('\n', offset);

  return text.slice(start, end < 0 ? undefined : end).trim().slice(0, CONTEXT_MAX);
};

export const isExcepted = (exceptions: Exception[], file: string, context: string, literal: string) => exceptions.some((e) => e.file === file && e.context === context && e.literal === literal);

export function scanUnlinked(files: Sheet[], exceptions: Exception[]): Drift {
  const styles = stylesOf(files);
  const by = new Map<string, UnlinkedStyle>();
  let excepted = 0;

  for (const file of files) {
    const place = placer(file.text);
    const seen = new Set<number>();
    for (const found of foundIn(file).sort((a, b) => a.offset - b.offset)) {
      const style = seen.has(found.offset) ? null : nearest(styles, hexOf(found.literal)!);
      seen.add(found.offset);
      if (!style) {
        continue;
      }
      const context = contextOf(file.text, found.offset);
      if (isExcepted(exceptions, file.path, context, found.literal)) {
        excepted++;
        continue;
      }
      const entry = by.get(style.id) ?? { id: style.id, token: style.token, value: style.value, occurrences: [] };
      entry.occurrences.push({ token: style.token, file: file.path, ...place(found.offset), text: found.text, literal: found.literal, context, replacement: REWRITES[found.syntax](style, found.prefix) });
      by.set(style.id, entry);
    }
  }

  return { styles: [...by.values()].sort((a, b) => b.occurrences.length - a.occurrences.length || a.token.localeCompare(b.token)), excepted };
}

export type Rewritable = Pick<Occurrence, 'file' | 'line' | 'col' | 'text' | 'replacement'>;

export async function planLink(read: ReadFile, occurrences: Rewritable[]): Promise<Planned> {
  const changes = [];
  for (const file of [...new Set(occurrences.map((o) => o.file))].sort()) {
    const before = (await read(file)) ?? '';
    const edits: Splice[] = [];
    for (const o of occurrences.filter((o) => o.file === file)) {
      const offset = offsetOf(before, o.line, o.col);
      if (before.slice(offset, offset + o.text.length) !== o.text) {
        return { ok: false, reason: `${file}: ${MISSING_FILE}` };
      }
      edits.push({ offset, length: o.text.length, next: o.replacement });
    }
    changes.push({ path: file, before, after: spliced(before, edits) });
  }

  return changes.length ? { ok: true, changes } : { ok: false, reason: NOTHING_TO_LINK };
}

export type Place = { file: string; line: number; col: number };

export function occurrencesAt(styles: UnlinkedStyle[], token: string, at?: Place): Occurrence[] {
  const all = styles.find((style) => style.token === token)?.occurrences ?? [];

  return at ? all.filter((o) => o.file === at.file && o.line === at.line && o.col === at.col) : all;
}
