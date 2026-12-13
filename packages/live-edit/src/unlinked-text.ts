import type { Sheet } from './css-tokens';
import { blanked, placer, stylesIn } from './design-system';
import { SIZES, WEIGHTS, Origin, scanTypography } from './type-styles';
import { contextOf, isExcepted, type Drift, type Exception, type Occurrence, type UnlinkedStyle } from './unlinked-colours';

export type Repeated = { label: string; count: number; places: { file: string; line: number; col: number }[] };

export type TextDrift = Drift & { repeated: Repeated[] };

enum Syntax {
  Css = 'css',
  Class = 'class'
}

type Ratio = { value: number; unit: 'ratio' | 'px' };

type Block = { file: string; syntax: Syntax; size: number; sizeAt: { offset: number; text: string }; raw: string[]; weight: number | null; leading: number | null; tracking: number | null };

type Def = { name: string; size: number; leading: number | null; theme: boolean };

const ROOT_PX = 16;
const SIZE_TOLERANCE_PX = 1;
const LEADING_TOLERANCE = 0.06;
const REPEAT_MIN = 3;
const MARKUP_FILE = /\.(svelte|vue|astro|html|jsx|tsx)$/;
const RULE = /[^{}]+\{([^{}]*)\}/g;
const DECLARATION = /([\w-]+)\s*:\s*([^;{}]+)/g;
const STYLE_ATTRIBUTE = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const CLASS_ATTRIBUTE = /\b(?:class|className)\s*=\s*("[^"]*"|'[^']*'|\{[^}]*\}|`[^`]*`)/g;
const CLASS_ARBITRARY = /(?<![\w[\]-])((?:[\w-]+:)*)(text|font|leading|tracking)-\[([^\]\s]+)\]/g;
const LENGTH = /^(-?\d*\.?\d+)(px|rem|em)$/;
const NUMBER = /^-?\d*\.?\d+$/;
const KEYWORD_WEIGHTS: Record<string, number> = { ...Object.fromEntries(Object.entries(WEIGHTS).map(([name, weight]) => [name, Number(weight)])), bold: 700, normal: 400 };

const lengthPx = (value: string): number | null => {
  const m = LENGTH.exec(value.trim());

  return m ? Number(m[1]) * (m[2] === 'px' ? 1 : ROOT_PX) : null;
};

const weightOf = (value: string): number | null => (NUMBER.test(value.trim()) ? Number(value) : (KEYWORD_WEIGHTS[value.trim()] ?? null));

const leadingRatio = (value: string, size: number): number | null => {
  if (NUMBER.test(value.trim())) {
    return Number(value);
  }
  const px = lengthPx(value);

  return px === null ? null : px / size;
};

const trackingEm = (value: string, size: number): number | null => {
  const m = LENGTH.exec(value.trim());

  return m ? (m[2] === 'em' ? Number(m[1]) : (Number(m[1]) * (m[2] === 'rem' ? ROOT_PX : 1)) / size) : null;
};

type Parts = { size?: { raw: string; offset: number; text?: string }; weight?: string; leading?: string; tracking?: string };

function blockOf(file: string, syntax: Syntax, parts: Parts): Block | null {
  const size = parts.size ? lengthPx(parts.size.raw) : null;
  const others = [parts.weight, parts.leading, parts.tracking].filter((v) => v !== undefined);
  if (!parts.size || size === null || !others.length) {
    return null;
  }

  return {
    file,
    syntax,
    size,
    sizeAt: { offset: parts.size.offset, text: parts.size.text ?? parts.size.raw },
    raw: [parts.size.raw, parts.weight, parts.leading, parts.tracking].filter((v): v is string => v !== undefined),
    weight: parts.weight === undefined ? null : weightOf(parts.weight),
    leading: parts.leading === undefined ? null : leadingRatio(parts.leading, size),
    tracking: parts.tracking === undefined ? null : trackingEm(parts.tracking, size)
  };
}

const PROPERTY_PART: Record<string, keyof Parts> = { 'font-size': 'size', 'font-weight': 'weight', 'line-height': 'leading', 'letter-spacing': 'tracking' };

function declarationBlock(file: string, body: string, base: number): Block | null {
  const parts: Parts = {};
  for (const m of blanked(body).matchAll(DECLARATION)) {
    const key = PROPERTY_PART[m[1]];
    const raw = m[2].trim();
    const offset = base + m.index! + m[0].length - m[2].length + (m[2].length - m[2].trimStart().length);
    if (key === 'size') {
      parts.size = { raw, offset };
    } else if (key) {
      parts[key] = raw;
    }
  }

  return blockOf(file, Syntax.Css, parts);
}

function classBlocks(file: Sheet): Block[] {
  const blocks: Block[] = [];
  for (const attribute of file.text.matchAll(CLASS_ATTRIBUTE)) {
    const base = attribute.index! + attribute[0].length - attribute[1].length;
    const parts: Parts = {};
    for (const m of attribute[1].matchAll(CLASS_ARBITRARY)) {
      const key = ({ text: 'size', font: 'weight', leading: 'leading', tracking: 'tracking' } as Record<string, keyof Parts>)[m[2]];
      const value = m[3].replace(/_/g, ' ');
      if (key === 'size') {
        parts.size = { raw: value, offset: base + m.index! + m[1].length, text: `${m[2]}-[${m[3]}]` };
      } else if (!(key === 'weight' && !weightOf(value))) {
        parts[key] = value;
      }
    }
    const block = blockOf(file.path, Syntax.Class, parts);
    if (block) {
      blocks.push(block);
    }
  }

  return blocks;
}

function blocksIn(file: Sheet): Block[] {
  const blocks: (Block | null)[] = [];
  for (const { offset, css } of stylesIn(file.path, file.text)) {
    for (const m of blanked(css).matchAll(RULE)) {
      blocks.push(declarationBlock(file.path, m[1], offset + m.index! + m[0].indexOf('{') + 1));
    }
  }
  if (MARKUP_FILE.test(file.path)) {
    for (const m of file.text.matchAll(STYLE_ATTRIBUTE)) {
      const value = m[1] ?? m[2];
      blocks.push(declarationBlock(file.path, value, m.index! + m[0].indexOf(value)));
    }
  }

  return [...blocks.filter((b): b is Block => b !== null), ...(MARKUP_FILE.test(file.path) ? classBlocks(file) : [])];
}

function defsOf(files: Sheet[]): Def[] {
  const themed = scanTypography(files).filter((row) => row.origin === Origin.Token && row.size && lengthPx(row.size) !== null);
  const theme = themed.map((row) => ({ name: row.name, size: lengthPx(row.size!)!, leading: row.leading ? leadingRatio(row.leading, lengthPx(row.size!)!) : null, theme: true }));
  const presets = Object.entries(SIZES).map(([key, [size, leading]]) => ({ name: `text-${key}`, size: lengthPx(size)!, leading: leadingRatio(leading, lengthPx(size)!), theme: false }));

  return [...theme, ...presets.filter((p) => !theme.some((t) => t.name === p.name))];
}

const eligible = (def: Def, block: Block) => def.theme || block.syntax === Syntax.Class;

function nearest(defs: Def[], block: Block): Def | null {
  const near = defs.filter((def) => eligible(def, block) && Math.abs(def.size - block.size) <= SIZE_TOLERANCE_PX && (def.leading === null || block.leading === null || Math.abs(def.leading - block.leading) <= LEADING_TOLERANCE));

  return near.sort((a, b) => Math.abs(a.size - block.size) - Math.abs(b.size - block.size))[0] ?? null;
}

const REWRITES: Record<Syntax, (def: Def) => string> = {
  [Syntax.Css]: (def) => `var(--${def.name})`,
  [Syntax.Class]: (def) => def.name
};

const keyOf = (block: Block) => [block.size, block.weight, block.leading === null ? null : block.leading.toFixed(2), block.tracking === null ? null : block.tracking.toFixed(3)].join('|');

export function scanUnlinkedText(files: Sheet[], exceptions: Exception[]): TextDrift {
  const defs = defsOf(files);
  const by = new Map<string, UnlinkedStyle>();
  const groups = new Map<string, { label: string; places: Repeated['places'] }>();
  let excepted = 0;

  for (const file of files) {
    const place = placer(file.text);
    for (const block of blocksIn(file)) {
      const def = nearest(defs, block);
      const at = place(block.sizeAt.offset);
      if (!def) {
        const group = groups.get(keyOf(block)) ?? { label: block.raw.join(' / '), places: [] };
        group.places.push({ file: file.path, ...at });
        groups.set(keyOf(block), group);
        continue;
      }
      const context = contextOf(file.text, block.sizeAt.offset);
      if (isExcepted(exceptions, file.path, context, block.sizeAt.text)) {
        excepted++;
        continue;
      }
      const entry = by.get(def.name) ?? { id: `text:${def.name}`, token: def.name, value: `${def.size}px`, occurrences: [] };
      const occurrence: Occurrence = { token: def.name, file: file.path, ...at, text: block.sizeAt.text, literal: block.sizeAt.text, context, replacement: REWRITES[block.syntax](def) };
      entry.occurrences.push(occurrence);
      by.set(def.name, entry);
    }
  }

  const repeated = [...groups.values()].filter((g) => g.places.length >= REPEAT_MIN).map((g) => ({ label: g.label, count: g.places.length, places: g.places }));

  return { styles: [...by.values()].sort((a, b) => b.occurrences.length - a.occurrences.length), excepted, repeated: repeated.sort((a, b) => b.count - a.count) };
}
