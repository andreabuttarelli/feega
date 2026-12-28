import { NEAR_DELTA, distance } from './colour-distance';
import { parseSheets, LIGHT, type Sheet } from './css-tokens';
import { placer } from './design-system';
import { SPACING_STEPS } from './tailwind-property';
import { colourOf } from './token-colour';
import { contextOf, declarationsOf, isExcepted, type Drift, type Exception, type Occurrence, type UnlinkedStyle } from './unlinked-colours';

enum Scale {
  Spacing = 'spacing',
  Radius = 'radius',
  Height = 'height',
  Shadow = 'shadow'
}

enum Syntax {
  Css = 'css',
  Class = 'class'
}

type Step = { px: number; token: string; css: string | null; utility: string };

type Rule = { properties: RegExp; classes: RegExp };

type Found = { scale: Scale; offset: number; text: string; literal: string; syntax: Syntax; prefix: string };

const ROOT_PX = 16;
const STEP_PX = 4;
const TOLERANCE_PX = 2;
const HAIRLINE_PX = 1;
const PILL_PX = 999;
const SHADOW_ALPHA_TOLERANCE = 0.1;
const MAX_VAR_DEPTH = 6;

const RULES: Record<Scale, Rule> = {
  [Scale.Spacing]: { properties: /^(?:(?:padding|margin)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|(?:row-|column-)?gap)$/, classes: /^(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy])$/ },
  [Scale.Radius]: { properties: /^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/, classes: /^rounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?$/ },
  [Scale.Height]: { properties: /^(?:min-|max-)?height$/, classes: /^(?:min-|max-)?h$/ },
  [Scale.Shadow]: { properties: /^box-shadow$/, classes: /^shadow$/ }
};

const PRESET_RADII: [number, string][] = [[2, 'xs'], [4, 'sm'], [6, 'md'], [8, 'lg'], [12, 'xl'], [16, '2xl'], [24, '3xl'], [32, '4xl']];

const SPACING_TOKEN = /^--(spacing|space)-([\w.-]+)$/;
const RADIUS_TOKEN = /^--radius(?:-([\w.-]+))?$/;
const HEIGHT_TOKEN = /^--(?:[\w-]*-)??(?<!line-)(?:height|size)(?:-[\w.-]+)?$/;
const SHADOW_TOKEN = /^--shadow(?:-([\w.-]+))?$/;
const BASE_TOKEN = '--spacing';

const MARKUP_FILE = /\.(svelte|vue|astro|html|jsx|tsx)$/;
const SHEET_FILE = /\.css$/;
const LENGTH = /(?<![\w.#-])(\d*\.?\d+)(px|rem)(?![\w%-])/g;
const ONE_LENGTH = /^(\d*\.?\d+)(px|rem)?$/;
const VAR = /var\(\s*(--[\w.-]+)\s*(?:,[^()]*)?\)/;
const CALC = /^calc\(\s*(\S+)\s*([+-])\s*(\S+)\s*\)$/;
const CLASS_ARBITRARY = /(?<![\w[\]-])((?:[\w-]+:)*)([a-z][a-z-]*?)-\[([^\]\s]+)\](?!\/)/g;
const IMPORTANT = /\s*!important\s*$/;
const LAYER_SPLIT = /,(?![^()]*\))/;
const SHADOW_COLOUR = /(?:rgba?|hsla?|oklch)\([^()]*\)|#[0-9a-f]{3,8}\b|\b(?:black|white|transparent)\b/i;

const pxOf = (raw: string): number | null => {
  const m = ONE_LENGTH.exec(raw.trim());

  return m && (m[2] || Number(m[1]) === 0) ? Number(m[1]) * (m[2] === 'rem' ? ROOT_PX : 1) : null;
};

const resolved = (raw: string, values: Map<string, string>, depth = 0): string => {
  const m = VAR.exec(raw);
  const value = m && depth < MAX_VAR_DEPTH ? values.get(m[1]) : undefined;

  return value === undefined ? raw : resolved(raw.replace(m![0], value), values, depth + 1);
};

const lengthOf = (raw: string, values: Map<string, string>): number | null => {
  const flat = resolved(raw, values).trim();
  const calc = CALC.exec(flat);
  if (!calc) {
    return pxOf(flat);
  }
  const [left, right] = [pxOf(calc[1]), pxOf(calc[3])];

  return left === null || right === null ? null : left + (calc[2] === '+' ? right : -right);
};

const declaredIn = (files: Sheet[]): Map<string, string> =>
  new Map(parseSheets(files.filter((f) => SHEET_FILE.test(f.path))).declared.filter((d) => d.mode === LIGHT).map((d) => [d.name, d.raw]));

const stepsFor = (values: Map<string, string>, pattern: RegExp, utility: (m: RegExpExecArray) => string): Step[] =>
  [...values].flatMap(([name, raw]) => {
    const m = pattern.exec(name);
    const px = m ? lengthOf(raw, values) : null;

    return m && px !== null ? [{ px, token: name, css: `var(${name})`, utility: utility(m) }] : [];
  });

function spacingSteps(values: Map<string, string>): Step[] {
  const named = stepsFor(values, SPACING_TOKEN, (m) => (m[1] === 'spacing' ? m[2] : `[var(${m[0]})]`));
  const base = lengthOf(values.get(BASE_TOKEN) ?? '', values);
  if (base === null) {
    return named;
  }

  return [...named, ...SPACING_STEPS.map((step) => ({ px: step * base, token: `spacing-${step}`, css: `calc(var(${BASE_TOKEN}) * ${step})`, utility: String(step) }))];
}

const spacingPresets = (): Step[] => SPACING_STEPS.map((step) => ({ px: step * STEP_PX, token: `spacing-${step}`, css: null, utility: String(step) }));

const radiusPresets = (): Step[] => PRESET_RADII.map(([px, name]) => ({ px, token: `rounded-${name}`, css: null, utility: name }));

type Table = Record<Scale, Record<Syntax, Step[]>>;

function tableOf(values: Map<string, string>): Table {
  const spacing = spacingSteps(values);
  const radius = stepsFor(values, RADIUS_TOKEN, (m) => m[1] ?? '');
  const height = stepsFor(values, HEIGHT_TOKEN, (m) => `[var(${m[0]})]`);
  const classSpacing = spacing.length ? spacing : spacingPresets();

  return {
    [Scale.Spacing]: { [Syntax.Css]: spacing, [Syntax.Class]: classSpacing },
    [Scale.Radius]: { [Syntax.Css]: radius, [Syntax.Class]: [...radius, ...radiusPresets().filter((p) => !radius.some((r) => r.utility === p.utility))] },
    [Scale.Height]: { [Syntax.Css]: height.length ? height : spacing, [Syntax.Class]: [...height, ...classSpacing] },
    [Scale.Shadow]: { [Syntax.Css]: [], [Syntax.Class]: [] }
  };
}

function nearestStep(steps: Step[], px: number): Step | null {
  const near = steps.filter((step) => Math.abs(step.px - px) <= TOLERANCE_PX);

  return near.sort((a, b) => Math.abs(a.px - px) - Math.abs(b.px - px))[0] ?? null;
}

type Layer = { inset: boolean; lengths: number[]; colour: string };

function layerOf(raw: string): Layer | null {
  const colour = SHADOW_COLOUR.exec(raw)?.[0] ?? '';
  const words = raw.replace(colour, ' ').trim().split(/\s+/);
  const lengths = words.filter((word) => word !== 'inset').map((word) => (Number(word) === 0 ? 0 : pxOf(word.replace(/^-/, ''))! * (word.startsWith('-') ? -1 : 1)));
  const hex = colour === 'transparent' ? '#00000000' : (colourOf(colour) ?? { black: '#000000', white: '#ffffff' }[colour.toLowerCase()]);
  if (!hex || lengths.length < 2 || lengths.some((n) => Number.isNaN(n))) {
    return null;
  }

  return { inset: words.includes('inset'), lengths: [0, 1, 2, 3].map((i) => lengths[i] ?? 0), colour: hex };
}

const layersOf = (raw: string): Layer[] | null => {
  const layers = raw.split(LAYER_SPLIT).map((layer) => layerOf(layer.trim()));

  return layers.every(Boolean) ? (layers as Layer[]) : null;
};

const alike = (a: Layer, b: Layer) => {
  const { delta, alpha } = distance(a.colour, b.colour);

  return a.inset === b.inset && a.lengths.every((n, i) => Math.abs(n - b.lengths[i]) <= TOLERANCE_PX) && delta < NEAR_DELTA && alpha < SHADOW_ALPHA_TOLERANCE;
};

function nearestShadow(values: Map<string, string>, literal: string): Step | null {
  const wanted = layersOf(literal);
  if (!wanted) {
    return null;
  }
  const token = [...values].find(([name, raw]) => {
    const layers = SHADOW_TOKEN.test(name) ? layersOf(resolved(raw, values)) : null;

    return layers?.length === wanted.length && layers.every((layer, i) => alike(layer, wanted[i]));
  })?.[0];

  return token ? { px: 0, token, css: `var(${token})`, utility: SHADOW_TOKEN.exec(token)![1] ?? '' } : null;
}

const scaleOf = (test: (rule: Rule) => boolean): Scale | null => Object.values(Scale).find((scale) => test(RULES[scale])) ?? null;

function cssFound(file: Sheet): Found[] {
  return declarationsOf(file).flatMap(({ property, value, offset }): Found[] => {
    const scale = scaleOf((rule) => rule.properties.test(property));
    if (!scale) {
      return [];
    }
    const plain = value.replace(IMPORTANT, '');
    const lead = plain.length - plain.trimStart().length;
    if (scale === Scale.Shadow) {
      const literal = plain.trim();

      return [{ scale, offset: offset + lead, text: literal, literal, syntax: Syntax.Css, prefix: '' }];
    }
    if (plain.includes('(')) {
      return [];
    }

    return [...plain.matchAll(LENGTH)].map((m) => ({ scale, offset: offset + m.index!, text: m[0], literal: m[0], syntax: Syntax.Css, prefix: '' }));
  });
}

function classFound(file: Sheet): Found[] {
  return [...file.text.matchAll(CLASS_ARBITRARY)].flatMap((m) => {
    const scale = scaleOf((rule) => rule.classes.test(m[2]));

    return scale ? [{ scale, offset: m.index! + m[1].length, text: m[0].slice(m[1].length), literal: m[3].replace(/_/g, ' '), syntax: Syntax.Class, prefix: m[2] }] : [];
  });
}

const foundIn = (file: Sheet): Found[] => [...cssFound(file), ...(MARKUP_FILE.test(file.path) ? classFound(file) : [])];

function stepFor(found: Found, table: Table, values: Map<string, string>): Step | null {
  if (found.scale === Scale.Shadow) {
    return nearestShadow(values, found.literal);
  }
  const px = pxOf(found.literal);
  if (px === null || px <= HAIRLINE_PX || (found.scale === Scale.Radius && px >= PILL_PX)) {
    return null;
  }

  return nearestStep(table[found.scale][found.syntax], px);
}

const REWRITES: Record<Syntax, (step: Step, prefix: string) => string> = {
  [Syntax.Css]: (step) => step.css!,
  [Syntax.Class]: (step, prefix) => (step.utility ? `${prefix}-${step.utility}` : prefix)
};

export function scanUnlinkedScales(files: Sheet[], exceptions: Exception[]): Drift {
  const values = declaredIn(files);
  const table = tableOf(values);
  const by = new Map<string, UnlinkedStyle>();
  let excepted = 0;

  for (const file of files) {
    const place = placer(file.text);
    for (const found of foundIn(file)) {
      const step = stepFor(found, table, values);
      if (!step) {
        continue;
      }
      const context = contextOf(file.text, found.offset);
      if (isExcepted(exceptions, file.path, context, found.literal)) {
        excepted++;
        continue;
      }
      const id = `${found.scale}:${step.token}`;
      const entry = by.get(id) ?? { id, token: step.token, value: found.scale === Scale.Shadow ? (values.get(step.token) ?? '') : `${step.px}px`, occurrences: [] };
      const occurrence: Occurrence = { token: step.token, file: file.path, ...place(found.offset), text: found.text, literal: found.literal, context, replacement: REWRITES[found.syntax](step, found.prefix) };
      entry.occurrences.push(occurrence);
      by.set(id, entry);
    }
  }

  return { styles: [...by.values()].sort((a, b) => b.occurrences.length - a.occurrences.length || a.token.localeCompare(b.token)), excepted };
}
