import type { Sheet } from './css-tokens';
import { Kind, blanked, placer, scanDesign, stylesIn } from './design-system';
import { Origin } from './type-origin';

export { Origin };

export type TypeRow = { id: string; name: string; origin: Origin; family: string | null; weight: string | null; size: string | null; leading: string | null; tracking: string | null; file: string; line: number; col: number };

type Specs = Pick<TypeRow, 'family' | 'weight' | 'size' | 'leading' | 'tracking'>;

export const SIZES: Record<string, [string, string]> = {
  xs: ['0.75rem', '1rem'],
  sm: ['0.875rem', '1.25rem'],
  base: ['1rem', '1.5rem'],
  lg: ['1.125rem', '1.75rem'],
  xl: ['1.25rem', '1.75rem'],
  '2xl': ['1.5rem', '2rem'],
  '3xl': ['1.875rem', '2.25rem'],
  '4xl': ['2.25rem', '2.5rem'],
  '5xl': ['3rem', '1'],
  '6xl': ['3.75rem', '1'],
  '7xl': ['4.5rem', '1'],
  '8xl': ['6rem', '1'],
  '9xl': ['8rem', '1']
};

export const WEIGHTS: Record<string, string> = { thin: '100', extralight: '200', light: '300', normal: '400', medium: '500', semibold: '600', bold: '700', extrabold: '800', black: '900' };

const LEADINGS: Record<string, string> = { none: '1', tight: '1.25', snug: '1.375', normal: '1.5', relaxed: '1.625', loose: '2' };

const PROPERTIES: Record<string, keyof Specs> = { 'font-family': 'family', 'font-weight': 'weight', 'font-size': 'size', 'line-height': 'leading', 'letter-spacing': 'tracking' };

const RULE = /([^{}]+)\{([^{}]*)\}/g;
const DECLARATION = /([\w-]+)\s*:\s*([^;{}]+)/g;
const TOKEN = /(--[\w-]+)\s*:\s*([^;{}]+)/g;
const THEME_SIZE = /^--text-([\w]+)$/;
const THEME_LEADING = /^--text-([\w]+)--line-height$/;
const THEME_FAMILY = /^--font-([a-z][\w-]*)$/;
const VAR_ONLY = /^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/;
const SIZE_PARTS = /^(-?\d*\.?\d+)(px|rem|em)?$/;
const WEIGHT_TOKEN = /^--font-weight/;
const PSEUDO = /:/;
const CSS_FILE = /\.css$/;
const VAR_DEPTH = 4;
const ROOT_PX = 16;
const LEADING_STEP_REM = 0.25;

const trimmed = (value: string) => value.trim().replace(/\s*!important$/, '');

const empty = (): Specs => ({ family: null, weight: null, size: null, leading: null, tracking: null });

function declaredTokens(files: Sheet[]): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const file of files) {
    for (const { css } of stylesIn(file.path, file.text)) {
      for (const m of blanked(css).matchAll(TOKEN)) {
        if (!tokens.has(m[1])) {
          tokens.set(m[1], trimmed(m[2]));
        }
      }
    }
  }

  return tokens;
}

function resolved(value: string, tokens: Map<string, string>): string {
  let current = value;
  for (let depth = 0; depth < VAR_DEPTH; depth++) {
    const name = VAR_ONLY.exec(current)?.[1];
    const next = name ? tokens.get(name) : undefined;
    if (next === undefined) {
      return current;
    }
    current = next;
  }

  return current;
}

const pxOf = (size: string | null): number => {
  const m = size ? SIZE_PARTS.exec(size.trim()) : null;
  if (!m) {
    return 0;
  }

  return Number(m[1]) * (m[2] === 'px' ? 1 : ROOT_PX);
};

function rulesOf(files: Sheet[], tokens: Map<string, string>): TypeRow[] {
  const rows: TypeRow[] = [];
  for (const file of files) {
    const place = placer(file.text);
    for (const { offset, css } of stylesIn(file.path, file.text)) {
      for (const rule of blanked(css).matchAll(RULE)) {
        const name = rule[1].trim().replace(/\s+/g, ' ');
        const specs = empty();
        for (const d of rule[2].matchAll(DECLARATION)) {
          const key = PROPERTIES[d[1]];
          if (key) {
            specs[key] = resolved(trimmed(d[2]), tokens);
          }
        }
        if (name.startsWith('@') || PSEUDO.test(name) || Object.values(specs).every((v) => v === null)) {
          continue;
        }
        const at = place(offset + rule.index! + rule[1].indexOf(name));
        rows.push({ id: `${Origin.Rule}:${file.path}:${name}:${at.line}:${at.col}`, name, origin: Origin.Rule, ...specs, file: file.path, line: at.line, col: at.col });
      }
    }
  }

  return rows;
}

function tokenRows(files: Sheet[]): TypeRow[] {
  const rows: TypeRow[] = [];
  for (const file of files.filter((f) => CSS_FILE.test(f.path))) {
    const place = placer(file.text);
    const found = [...blanked(file.text).matchAll(TOKEN)].map((m) => ({ name: m[1], value: trimmed(m[2]), at: place(m.index!) }));
    for (const { name, value, at } of found) {
      const size = THEME_SIZE.exec(name)?.[1];
      const family = THEME_FAMILY.exec(name)?.[1];
      const isSize = size !== undefined && SIZE_PARTS.test(value);
      const isFamily = !isSize && family !== undefined && !WEIGHT_TOKEN.test(name) && !SIZE_PARTS.test(value);
      if (!isSize && !isFamily) {
        continue;
      }
      const leading = isSize ? found.find((f) => THEME_LEADING.exec(f.name)?.[1] === size)?.value : undefined;
      const specs = { ...empty(), ...(isSize ? { size: value, leading: leading ?? null } : { family: value }) };
      rows.push({ id: `${Origin.Token}:${name}`, name: name.slice(2), origin: Origin.Token, ...specs, file: file.path, line: at.line, col: at.col });
    }
  }

  return rows;
}

const classKey = (table: Record<string, unknown>, prefix: string, key: string) => (key in table ? `${prefix}-${key}` : `${prefix}-[${key}]`);

function classRows(files: Sheet[], themeSizes: Map<string, TypeRow>): TypeRow[] {
  const items = scanDesign(files).filter((item) => item.kind === Kind.TextStyle && item.parts);

  return items.map((item) => {
    const { size = '', weight = '', leading = '' } = item.parts!;
    const themed = themeSizes.get(size);
    const scale = SIZES[size];
    const specs: Specs = {
      family: null,
      size: themed?.size ?? scale?.[0] ?? (size || null),
      weight: weight ? (WEIGHTS[weight] ?? weight) : null,
      leading: leading ? (LEADINGS[leading] ?? (/^\d+$/.test(leading) ? `${Number(leading) * LEADING_STEP_REM}rem` : leading)) : (themed?.leading ?? scale?.[1] ?? null),
      tracking: null
    };
    const name = [size && classKey(SIZES, 'text', size), weight && classKey(WEIGHTS, 'font', weight), leading && classKey(LEADINGS, 'leading', leading)].filter(Boolean).join(' ');
    const use = item.uses[0];

    return { id: `${Origin.Class}:${name}`, name, origin: Origin.Class, ...specs, file: use.file, line: use.line, col: use.col };
  });
}

export function scanTypography(files: Sheet[]): TypeRow[] {
  const tokens = declaredTokens(files);
  const fromTokens = tokenRows(files);
  const themeSizes = new Map(fromTokens.filter((r) => r.size).map((r) => [r.name.replace(/^text-/, ''), r]));
  const named = new Set(fromTokens.map((r) => r.name));
  const classes = classRows(files, themeSizes).filter((r) => !named.has(r.name));
  const rows = [...rulesOf(files, tokens), ...fromTokens, ...classes];

  return rows.sort((a, b) => pxOf(b.size) - pxOf(a.size) || a.name.localeCompare(b.name));
}
